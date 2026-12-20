import { Hono } from "hono";
import { z } from "zod";
import { prisma } from "@finanzas/api/lib/db";
import { recordBalanceChange } from "@finanzas/api/lib/internal-categories";
import { ACCOUNT_TYPE_ORDER } from "@finanzas/shared/account-types";
import { allowedCurrencies } from "@finanzas/shared/currencies";
import { deleteStoredFiles } from "@finanzas/api/lib/attachments";
import { detachTransfer } from "@finanzas/api/lib/account-deletion";
import { listAccounts } from "@finanzas/api/lib/queries/accounts";
import type { AppEnv } from "../env";
import { requireUser } from "../middleware/session";
import { jsonBody } from "../validate";

const accountType = z.enum(ACCOUNT_TYPE_ORDER);
const day = z.number().int().min(1).max(31).nullable().optional();

const createSchema = z.object({
  name: z.string().min(1),
  type: accountType,
  balance: z.number(),
  // Sin moneda: la principal del usuario
  currency: z.string().length(3).optional(),
  includeInBalance: z.boolean().default(true),
  creditLimit: z.number().nullable().optional(),
  cutoffDay: day,
  paymentDay: day,
});

const updateSchema = z.object({
  name: z.string().min(1).optional(),
  type: accountType.optional(),
  balance: z.number().optional(),
  currency: z.string().length(3).optional(),
  includeInBalance: z.boolean().optional(),
  creditLimit: z.number().nullable().optional(),
  cutoffDay: day,
  paymentDay: day,
});

function currencyNotAllowed(currency: string) {
  return { error: `Agrega ${currency} a tus monedas en Mi perfil para usarla` };
}

/** Transferencias de la cuenta, de salida o de entrada */
function transfersOf(accountId: string) {
  return {
    type: "TRANSFER" as const,
    OR: [{ accountId }, { transferAccountId: accountId }],
  };
}

function findOwned(id: string, userId: string) {
  return prisma.account.findFirst({ where: { id, userId } });
}

export const accounts = new Hono<AppEnv>()
  .use(requireUser)

  .get("/", async (c) => c.json(await listAccounts(c.var.user.id)))

  .post("/", jsonBody(createSchema, { details: true }), async (c) => {
    const user = c.var.user;
    const data = c.req.valid("json");
    try {
      const currency = data.currency ?? user.primaryCurrency;
      if (!allowedCurrencies(user).includes(currency)) {
        return c.json(currencyNotAllowed(currency), 400);
      }
      const account = await prisma.$transaction(async (tx) => {
        // La cuenta nace en 0 y el balance entra como movimiento de
        // "Balance inicial", para que quede registrado cuándo se capturó
        const created = await tx.account.create({
          data: {
            userId: user.id,
            name: data.name,
            type: data.type,
            balance: 0,
            currency,
            includeInBalance: data.type === "VOUCHER" ? false : data.includeInBalance,
            creditLimit: data.type === "CREDIT" ? (data.creditLimit ?? null) : null,
            cutoffDay: data.type === "CREDIT" ? (data.cutoffDay ?? null) : null,
            paymentDay: data.type === "CREDIT" ? (data.paymentDay ?? null) : null,
          },
        });
        await recordBalanceChange(tx, {
          account: created,
          from: 0,
          to: data.balance,
          key: "INITIAL_BALANCE",
        });
        return tx.account.findUniqueOrThrow({ where: { id: created.id } });
      });
      return c.json(account, 201);
    } catch (error) {
      console.error("Create account error:", error);
      return c.json({ error: "Error al crear" }, 500);
    }
  })

  .patch("/:id", jsonBody(updateSchema), async (c) => {
    const user = c.var.user;
    const id = c.req.param("id");
    const { balance, ...data } = c.req.valid("json");
    try {
      const existing = await findOwned(id, user.id);
      if (!existing) return c.json({ error: "No encontrado" }, 404);

      if (data.currency !== undefined && data.currency !== existing.currency) {
        if (!allowedCurrencies(user).includes(data.currency)) {
          return c.json(currencyNotAllowed(data.currency), 400);
        }
        // Las transferencias mueven el mismo monto entre las dos cuentas: con
        // otra moneda en una de ellas dejarían de cuadrar
        if ((await prisma.transaction.count({ where: transfersOf(id) })) > 0) {
          return c.json({ error: "La cuenta tiene transferencias: su moneda no se puede cambiar" }, 400);
        }
      }

      // Los vales no cuentan en el balance, tampoco si la cuenta era de otro tipo
      if ((data.type ?? existing.type) === "VOUCHER") data.includeInBalance = false;

      // El balance no se sobrescribe: la diferencia se registra como un
      // movimiento de "Ajuste de cuenta" (con el tipo de cuenta ya actualizado)
      const account = await prisma.$transaction(async (tx) => {
        const updated = await tx.account.update({ where: { id }, data });
        if (balance === undefined) return updated;
        const adjustment = await recordBalanceChange(tx, {
          account: updated,
          from: updated.balance,
          to: balance,
          key: "ADJUSTMENT",
        });
        return adjustment ? tx.account.findUniqueOrThrow({ where: { id } }) : updated;
      });
      return c.json(account);
    } catch (error) {
      console.error("Update account error:", error);
      return c.json({ error: "Error al actualizar" }, 500);
    }
  })

  .delete("/:id", async (c) => {
    const id = c.req.param("id");
    try {
      const existing = await findOwned(id, c.var.user.id);
      if (!existing) return c.json({ error: "No encontrado" }, 404);

      // Contar uso: movimientos propios de la cuenta, transferencias con otras
      // cuentas y suscripciones vinculadas
      const [ownTxCount, transferCount, subCount] = await Promise.all([
        prisma.transaction.count({ where: { accountId: id, type: { not: "TRANSFER" } } }),
        prisma.transaction.count({ where: transfersOf(id) }),
        prisma.subscription.count({ where: { accountId: id } }),
      ]);
      const txCount = ownTxCount + transferCount;

      // ?check=true: solo informa el uso (para la confirmación), no borra
      if (c.req.query("check") === "true") {
        return c.json({ txCount, ownTxCount, transferCount, subCount });
      }

      if (txCount + subCount > 0 && c.req.query("force") !== "true") {
        return c.json(
          {
            error: "Cuenta en uso",
            txCount,
            ownTxCount,
            transferCount,
            subCount,
            message: `Esta cuenta tiene ${txCount} movimiento(s) y ${subCount} suscripción(es) vinculada(s). Usa ?force=true para desvincular y eliminar.`,
          },
          409
        );
      }

      // Todo en una transacción: si algo falla no queda nada borrado a medias.
      // - Movimientos propios de la cuenta (no transferencias): se borran
      // - Transferencias con otra cuenta: esa cuenta conserva su mitad como
      //   ingreso o gasto, sin cambiar su balance (ver detachTransfer)
      // - Suscripciones de la cuenta: se borran
      const result = await prisma.$transaction(async (tx) => {
        const transfers = await tx.transaction.findMany({
          where: transfersOf(id),
          select: { id: true, accountId: true, transferAccountId: true, description: true },
        });

        const toDelete: string[] = [];
        let converted = 0;
        for (const transfer of transfers) {
          const detached = detachTransfer(transfer, existing);
          if (detached.action === "delete") {
            toDelete.push(transfer.id);
          } else {
            await tx.transaction.update({ where: { id: transfer.id }, data: detached.data });
            converted++;
          }
        }

        const deletedWhere = {
          OR: [{ accountId: id, type: { not: "TRANSFER" as const } }, { id: { in: toDelete } }],
        };
        // Los registros de adjuntos se borran en cascada; los archivos, después
        const attachments = await tx.attachment.findMany({
          where: { transaction: deletedWhere },
          select: { storageKey: true },
        });
        const { count: deletedTxs } = await tx.transaction.deleteMany({ where: deletedWhere });
        await tx.subscription.deleteMany({ where: { accountId: id } });
        await tx.account.delete({ where: { id } });
        return { deletedTxs, converted, keys: attachments.map((a) => a.storageKey) };
      });
      await deleteStoredFiles(result.keys);

      return c.json({
        ok: true,
        deletedTxs: result.deletedTxs,
        convertedTransfers: result.converted,
        deletedSubs: subCount,
      });
    } catch (error) {
      console.error("Delete account error:", error);
      return c.json({ error: "Error al eliminar" }, 500);
    }
  });

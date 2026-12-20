import { Hono } from "hono";
import { z } from "zod";
import { prisma } from "@finanzas/api/lib/db";
import { recordBalanceChange } from "@finanzas/api/lib/internal-categories";
import { ACCOUNT_TYPE_ORDER } from "@finanzas/shared/account-types";
import { allowedCurrencies } from "@finanzas/shared/currencies";
import { nameTakenError } from "@finanzas/api/lib/accounts";
import { listAccounts } from "@finanzas/api/lib/queries/accounts";
import type { AppEnv } from "../env";
import { requireUser } from "../middleware/session";
import { jsonBody } from "../validate";

const accountType = z.enum(ACCOUNT_TYPE_ORDER);
const day = z.number().int().min(1).max(31).nullable().optional();

const createSchema = z.object({
  name: z.string().trim().min(1),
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
  name: z.string().trim().min(1).optional(),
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

  /** Las cuentas activas; con ?archived=true, solo las archivadas */
  .get("/", async (c) => c.json(await listAccounts(c.var.user.id, c.req.query("archived") === "true")))

  .post("/", jsonBody(createSchema, { details: true }), async (c) => {
    const user = c.var.user;
    const data = c.req.valid("json");
    try {
      const currency = data.currency ?? user.primaryCurrency;
      if (!allowedCurrencies(user).includes(currency)) {
        return c.json(currencyNotAllowed(currency), 400);
      }
      const taken = await nameTakenError(user.id, data.name);
      if (taken) return c.json({ error: taken }, 409);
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

      // Las que ya se llamaban igual de antes se pueden seguir guardando
      if (data.name !== undefined && data.name !== existing.name) {
        const taken = await nameTakenError(user.id, data.name, id);
        if (taken) return c.json({ error: taken }, 409);
      }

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

  /**
   * Las cuentas no se borran: se archivan, con sus movimientos y su saldo
   * intactos. Sigue siendo DELETE para que las apps instaladas anteriores,
   * que mandan ?force=true, también archiven.
   */
  .delete("/:id", async (c) => {
    const id = c.req.param("id");
    try {
      const existing = await findOwned(id, c.var.user.id);
      if (!existing) return c.json({ error: "No encontrado" }, 404);

      // ?check=true: solo informa el uso, para la confirmación de esas apps
      if (c.req.query("check") === "true") {
        const [ownTxCount, transferCount, subCount] = await Promise.all([
          prisma.transaction.count({ where: { accountId: id, type: { not: "TRANSFER" } } }),
          prisma.transaction.count({ where: transfersOf(id) }),
          prisma.subscription.count({ where: { accountId: id } }),
        ]);
        return c.json({ txCount: ownTxCount + transferCount, ownTxCount, transferCount, subCount });
      }

      // Seguirían cobrándose en una cuenta que ya no se ve
      const activeSubs = await prisma.subscription.count({ where: { accountId: id, isActive: true } });
      if (activeSubs > 0) {
        const subs = activeSubs === 1 ? "1 suscripción activa" : `${activeSubs} suscripciones activas`;
        return c.json({ error: `Tiene ${subs}: cambia su cuenta o desactívala antes de archivar` }, 409);
      }

      if (!existing.archivedAt) {
        await prisma.account.update({ where: { id }, data: { archivedAt: new Date() } });
      }
      return c.json({ ok: true, deletedTxs: 0, convertedTransfers: 0, deletedSubs: 0 });
    } catch (error) {
      console.error("Archive account error:", error);
      return c.json({ error: "Error al archivar" }, 500);
    }
  })

  /** Reactiva una cuenta archivada */
  .post("/:id/restore", async (c) => {
    const id = c.req.param("id");
    const { count } = await prisma.account.updateMany({
      where: { id, userId: c.var.user.id },
      data: { archivedAt: null },
    });
    return count > 0 ? c.json({ ok: true }) : c.json({ error: "No encontrado" }, 404);
  });

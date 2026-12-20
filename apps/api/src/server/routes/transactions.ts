import { Hono } from "hono";
import { z } from "zod";
import type { Account, AccountType } from "@prisma/client";
import { archivedError } from "@finanzas/api/lib/accounts";
import { prisma } from "@finanzas/api/lib/db";
import { listTransactions, pageTransactions } from "@finanzas/api/lib/queries/transactions";
import { parseTransactionFilters, type TransactionFilters } from "@finanzas/shared/transaction-filters";
import { dateParam } from "@finanzas/shared/search-params";
import { getTransactionFormOptions } from "@finanzas/api/lib/transaction-form-options";
import { chargeDueSubscriptions } from "@finanzas/api/lib/subscription-charges";
import { createMsiPurchase } from "@finanzas/api/lib/msi";
import { msiParentRevertAmount } from "@finanzas/api/lib/msi-installments";
import {
  applyBalanceDeltas,
  balanceEffects,
  editEffects,
  revertEffects,
} from "@finanzas/api/lib/transaction-balance";
import { isCardPayment } from "@finanzas/shared/account-types";
import { ensureInternalCategory } from "@finanzas/api/lib/internal-categories";
import { resolveTransactionAmount } from "@finanzas/api/lib/exchange-rates";
import { ATTACHMENT_SELECT, AttachmentError, deleteStoredFiles, saveAttachments } from "@finanzas/api/lib/attachments";
import { MAX_ATTACHMENT_BYTES } from "@finanzas/shared/attachment-rules";
import type { AppEnv } from "../env";
import { requireUser } from "../middleware/session";
import { jsonBody } from "../validate";

// Acepta "YYYY-MM-DD" como medianoche local (no UTC)
const date = z.string().transform((s) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return new Date(s + "T00:00:00");
  return new Date(s);
});

const createSchema = z.object({
  type: z.enum(["INCOME", "EXPENSE", "TRANSFER"]),
  amount: z.number().positive(),
  date,
  description: z.string().min(1),
  category: z.string().nullable().optional(),
  categoryId: z.string().nullable().optional(),
  accountId: z.string(),
  transferAccountId: z.string().nullable().optional(),
  subscriptionId: z.string().nullable().optional(),
  isMsi: z.boolean().optional(),
  msiInstallments: z.number().int().min(2).max(48).optional(),
  // Moneda del monto; si no es la de la cuenta se convierte con la tasa de hoy
  currency: z.string().length(3).optional(),
  // Lo que se cobró en la moneda de la cuenta, si no coincide con la tasa
  accountAmount: z.number().positive().optional(),
});

const updateSchema = z.object({
  type: z.enum(["INCOME", "EXPENSE", "TRANSFER"]).optional(),
  amount: z.number().positive().optional(),
  date: date.optional(),
  description: z.string().min(1).optional(),
  category: z.string().nullable().optional(),
  categoryId: z.string().nullable().optional(),
  accountId: z.string().optional(),
  transferAccountId: z.string().nullable().optional(),
  subscriptionId: z.string().nullable().optional(),
  // Moneda del monto; si no es la de la cuenta se convierte
  currency: z.string().length(3).optional(),
  // Lo que se cobró en la moneda de la cuenta, si no coincide con la tasa
  accountAmount: z.number().positive().optional(),
});

type Failure = { error: string; status: 400 | 404 };
const fail = (error: string, status: 400 | 404): Failure => ({ error, status });

/**
 * Valida la cuenta destino de una transferencia: requerida, distinta de la de
 * origen, del usuario, en la misma moneda y sin archivar (salvo las de
 * `keep`, que ya eran del movimiento). Devuelve su tipo.
 */
async function checkTransferAccount(
  userId: string,
  account: Account,
  transferAccountId: string | null | undefined,
  keep: (string | null)[] = []
): Promise<Failure | { type: AccountType }> {
  if (!transferAccountId) return fail("Cuenta destino requerida", 400);
  if (transferAccountId === account.id) return fail("Las cuentas deben ser distintas", 400);
  const transfer = await prisma.account.findFirst({ where: { id: transferAccountId, userId } });
  if (!transfer) return fail("Cuenta destino no encontrada", 404);
  if (transfer.archivedAt && !keep.includes(transfer.id)) return fail(archivedError(transfer), 400);
  if (transfer.currency !== account.currency) {
    return fail(`No se puede transferir entre cuentas en ${account.currency} y ${transfer.currency}`, 400);
  }
  return { type: transfer.type };
}

/**
 * La categoría tiene que ser del usuario, una subcategoría y no interna.
 * `keep` es la que ya tenía el movimiento: esa se puede seguir guardando.
 */
async function checkCategory(userId: string, categoryId: string, keep?: string | null): Promise<Failure | null> {
  const cat = await prisma.category.findFirst({ where: { id: categoryId, userId } });
  if (!cat) return fail("Categoría no encontrada", 404);
  if (categoryId === keep) return null;
  // La principal solo agrupa: el movimiento va a una subcategoría
  if (!cat.parentId) return fail("Elige una subcategoría", 400);
  // Las internas (ajustes, pago de tarjeta) solo las asigna el sistema
  if (cat.kind === "INTERNAL") return fail("Categoría no disponible", 400);
  return null;
}

async function checkSubscription(userId: string, subscriptionId: string): Promise<Failure | null> {
  const sub = await prisma.subscription.findFirst({ where: { id: subscriptionId, userId } });
  return sub ? null : fail("Suscripción no encontrada", 404);
}

function accountCurrencyRequired(currency: string) {
  return { error: `El monto debe ir en ${currency}, la moneda de la cuenta` };
}

/** Los filtros de la URL; null si uno viene mal formado, en vez de ignorarlo en silencio */
function readFilters(params: URLSearchParams): TransactionFilters | null {
  const filters = parseTransactionFilters(params);
  const malformed =
    (params.get("from") && !filters.from) ||
    (params.get("to") && !filters.to) ||
    (params.get("type") && !filters.type);
  return malformed ? null : filters;
}

export const transactions = new Hono<AppEnv>()
  .use(requireUser)

  .get("/", async (c) => {
    const filters = readFilters(new URL(c.req.url).searchParams);
    if (!filters) return c.json({ error: "Filtros inválidos" }, 400);
    // Registra antes los cobros de suscripciones que ya tocan (como hacía la página)
    await chargeDueSubscriptions(c.var.user.id);
    return c.json(await listTransactions(c.var.user.id, filters));
  })

  /** La lista por páginas de días completos, con los totales del filtro */
  .get("/page", async (c) => {
    const params = new URL(c.req.url).searchParams;
    const filters = readFilters(params);
    const before = dateParam(params.get("before") ?? undefined);
    if (!filters || (params.get("before") && !before)) return c.json({ error: "Filtros inválidos" }, 400);
    if (!before) await chargeDueSubscriptions(c.var.user.id);
    return c.json(await pageTransactions(c.var.user, filters, before));
  })

  /** Lo que necesita el formulario de movimientos (cuentas, categorías, tasas…) */
  .get("/form-options", async (c) => c.json(await getTransactionFormOptions(c.var.user)))

  .post("/", jsonBody(createSchema, { details: true }), async (c) => {
    const user = c.var.user;
    const data = c.req.valid("json");
    try {
      const account = await prisma.account.findFirst({
        where: { id: data.accountId, userId: user.id },
      });
      if (!account) return c.json({ error: "Cuenta no encontrada" }, 404);
      if (account.archivedAt) return c.json({ error: archivedError(account) }, 400);

      let transferAccountType: AccountType | null = null;
      if (data.type === "TRANSFER") {
        const transfer = await checkTransferAccount(user.id, account, data.transferAccountId);
        if ("error" in transfer) return c.json({ error: transfer.error }, transfer.status);
        transferAccountType = transfer.type;
      }

      if (data.categoryId) {
        const failure = await checkCategory(user.id, data.categoryId);
        if (failure) return c.json({ error: failure.error }, failure.status);
      }
      if (data.subscriptionId) {
        const failure = await checkSubscription(user.id, data.subscriptionId);
        if (failure) return c.json({ error: failure.error }, failure.status);
      }

      // Monto en otra moneda: solo en gastos e ingresos (las transferencias van
      // entre cuentas de la misma moneda y los MSI son en la de la tarjeta)
      const isMsi = Boolean(data.isMsi && data.msiInstallments);
      const foreign = data.currency !== undefined && data.currency !== account.currency;
      if (foreign && (data.type === "TRANSFER" || isMsi)) {
        return c.json(accountCurrencyRequired(account.currency), 400);
      }
      const resolved = await resolveTransactionAmount(user, {
        amount: data.amount,
        currency: data.currency,
        accountCurrency: account.currency,
        accountAmount: data.accountAmount,
      });
      if (!resolved.ok) return c.json({ error: resolved.error }, 400);
      const amount = resolved.value.amount;

      // MSI: solo gastos en cuenta de crédito
      if (isMsi) {
        if (data.type !== "EXPENSE" || account.type !== "CREDIT") {
          return c.json({ error: "MSI solo aplica a gastos en tarjetas de crédito" }, 400);
        }
        const result = await createMsiPurchase({
          userId: user.id,
          accountId: data.accountId,
          totalAmount: data.amount,
          installments: data.msiInstallments!,
          description: data.description,
          category: data.category ?? undefined,
          categoryId: data.categoryId ?? undefined,
          startDate: data.date,
        });
        return c.json(result, 201);
      }

      const created = await prisma.$transaction(async (tx) => {
        // Un pago de tarjeta lleva siempre su categoría interna
        const categoryId =
          data.type === "TRANSFER" && isCardPayment(account.type, transferAccountType)
            ? await ensureInternalCategory(tx, user.id, "CARD_PAYMENT")
            : (data.categoryId ?? null);
        const row = await tx.transaction.create({
          data: {
            userId: user.id,
            type: data.type,
            amount,
            originalAmount: resolved.value.originalAmount,
            originalCurrency: resolved.value.originalCurrency,
            exchangeRate: resolved.value.exchangeRate,
            date: data.date,
            description: data.description,
            category: data.category ?? null,
            categoryId,
            accountId: data.accountId,
            transferAccountId: data.transferAccountId ?? null,
            subscriptionId: data.subscriptionId ?? null,
          },
        });
        await applyBalanceDeltas(
          tx,
          balanceEffects({
            type: data.type,
            amount,
            accountId: data.accountId,
            accountType: account.type,
            transferAccountId: data.transferAccountId,
            transferAccountType,
          })
        );
        return row;
      });
      return c.json(created, 201);
    } catch (error) {
      console.error("Create tx error:", error);
      return c.json({ error: (error instanceof Error && error.message) || "Error al crear" }, 500);
    }
  })

  .patch("/:id", jsonBody(updateSchema), async (c) => {
    const user = c.var.user;
    const id = c.req.param("id");
    const input = c.req.valid("json");
    try {
      const existing = await prisma.transaction.findFirst({
        where: { id, userId: user.id },
        include: { account: true, transferAccount: true },
      });
      if (!existing) return c.json({ error: "No encontrado" }, 404);

      // Si es MSI padre o hijo, no permitir editar (es complejo revertir las mensualidades)
      if (existing.isMsi) {
        return c.json(
          { error: "Las transacciones MSI no se pueden editar. Elimínalas y crea nuevas." },
          400
        );
      }

      // En un pago de tarjeta solo se cambian el monto y la fecha: cuentas,
      // descripción y categoría las fija el sistema
      const wasCardPayment =
        existing.type === "TRANSFER" &&
        isCardPayment(existing.account.type, existing.transferAccount?.type);
      const data: typeof input = wasCardPayment ? { amount: input.amount, date: input.date } : input;
      const { currency: inputCurrency, accountAmount, ...fields } = data;
      const type = data.type ?? existing.type;
      const accountId = data.accountId ?? existing.accountId;
      const transferAccountId =
        type === "TRANSFER"
          ? data.transferAccountId !== undefined
            ? data.transferAccountId
            : existing.transferAccountId
          : null;

      const account = await prisma.account.findFirst({ where: { id: accountId, userId: user.id } });
      if (!account) return c.json({ error: "Cuenta no encontrada" }, 404);
      // Lo que ya era de una cuenta archivada se puede corregir
      const current = [existing.accountId, existing.transferAccountId];
      if (account.archivedAt && !current.includes(account.id)) {
        return c.json({ error: archivedError(account) }, 400);
      }

      let transferAccountType: AccountType | null = null;
      if (type === "TRANSFER") {
        const transfer = await checkTransferAccount(user.id, account, transferAccountId, current);
        if ("error" in transfer) return c.json({ error: transfer.error }, transfer.status);
        transferAccountType = transfer.type;
      }

      // Los que ya estaban en una principal o una interna (p. ej. de un
      // respaldo viejo) se pueden seguir guardando sin cambiarla
      if (data.categoryId) {
        const failure = await checkCategory(user.id, data.categoryId, existing.categoryId);
        if (failure) return c.json({ error: failure.error }, failure.status);
      }
      if (data.subscriptionId) {
        const failure = await checkSubscription(user.id, data.subscriptionId);
        if (failure) return c.json({ error: failure.error }, failure.status);
      }

      // Monto en la moneda de la cuenta. Si el movimiento ya estaba convertido y
      // no cambian la moneda ni la cuenta, se conserva la tasa con que se guardó
      const currency = inputCurrency ?? existing.originalCurrency ?? account.currency;
      if (currency !== account.currency && type === "TRANSFER") {
        return c.json(accountCurrencyRequired(account.currency), 400);
      }
      const amountChanges =
        data.amount !== undefined ||
        inputCurrency !== undefined ||
        accountAmount !== undefined ||
        accountId !== existing.accountId;
      const resolved = amountChanges
        ? await resolveTransactionAmount(user, {
            amount:
              data.amount ??
              (existing.originalAmount && existing.originalCurrency === currency
                ? existing.originalAmount
                : existing.amount),
            currency,
            accountCurrency: account.currency,
            reuseRate:
              existing.originalCurrency === currency && existing.accountId === accountId
                ? existing.exchangeRate && Number(existing.exchangeRate)
                : null,
            accountAmount,
          })
        : null;
      if (resolved && !resolved.ok) return c.json({ error: resolved.error }, 400);
      const amount = resolved?.ok ? resolved.value.amount : existing.amount;

      // Revertir el efecto anterior en los balances y aplicar el nuevo
      const deltas = editEffects(
        {
          type: existing.type,
          amount: existing.amount,
          accountId: existing.accountId,
          accountType: existing.account.type,
          transferAccountId: existing.transferAccountId,
          transferAccountType: existing.transferAccount?.type,
        },
        {
          type,
          amount,
          accountId,
          accountType: account.type,
          transferAccountId,
          transferAccountType,
        }
      );

      const updated = await prisma.$transaction(async (tx) => {
        await applyBalanceDeltas(tx, deltas);
        // Si queda como pago de tarjeta (o lo era sin categoría), lleva la suya
        const cardPaymentCategory =
          type === "TRANSFER" && isCardPayment(account.type, transferAccountType)
            ? await ensureInternalCategory(tx, user.id, "CARD_PAYMENT")
            : undefined;
        return tx.transaction.update({
          where: { id },
          data: {
            ...fields,
            ...(resolved?.ok && resolved.value),
            transferAccountId,
            ...(cardPaymentCategory && { categoryId: cardPaymentCategory }),
          },
        });
      });
      return c.json(updated);
    } catch (error) {
      console.error("Update tx error:", error);
      return c.json({ error: "Error al actualizar" }, 500);
    }
  })

  .delete("/:id", async (c) => {
    const id = c.req.param("id");
    try {
      const existing = await prisma.transaction.findFirst({
        where: { id, userId: c.var.user.id },
        include: { account: true, transferAccount: true },
      });
      if (!existing) return c.json({ error: "No encontrado" }, 404);

      // Adjuntos del movimiento (y de sus mensualidades si es MSI padre): los
      // registros se borran en cascada; los archivos, después del commit
      const attachments = await prisma.attachment.findMany({
        where: { OR: [{ transactionId: existing.id }, { transaction: { msiParentId: existing.id } }] },
        select: { storageKey: true },
      });

      await prisma.$transaction(async (tx) => {
        if (existing.isMsi && existing.msiParentId === null && existing.msiInstallments) {
          // MSI padre: se borran las mensualidades y se revierte la deuda (sin
          // contar las mensualidades que ya se habían borrado)
          const children = await tx.transaction.findMany({
            where: { msiParentId: existing.id },
            select: { amount: true },
          });
          await tx.transaction.deleteMany({ where: { msiParentId: existing.id } });
          await tx.account.update({
            where: { id: existing.accountId },
            data: {
              balance: {
                decrement: msiParentRevertAmount({
                  totalAmount: existing.amount,
                  installments: existing.msiInstallments,
                  remainingChildren: children.map((ch) => ch.amount),
                }),
              },
            },
          });
        } else if (existing.isMsi && existing.msiParentId) {
          // MSI hijo: solo decrementar su monto
          await tx.account.update({
            where: { id: existing.accountId },
            data: { balance: { decrement: existing.amount } },
          });
        } else {
          await applyBalanceDeltas(
            tx,
            revertEffects({
              type: existing.type,
              amount: existing.amount,
              accountId: existing.accountId,
              accountType: existing.account.type,
              transferAccountId: existing.transferAccountId,
              transferAccountType: existing.transferAccount?.type,
            })
          );
        }
        await tx.transaction.delete({ where: { id } });
      });
      await deleteStoredFiles(attachments.map((a) => a.storageKey));

      return c.json({ ok: true });
    } catch (error) {
      console.error("Delete tx error:", error);
      return c.json({ error: "Error al eliminar" }, 500);
    }
  })

  /** Adjuntos de un movimiento del usuario */
  .get("/:id/attachments", async (c) => {
    const attachments = await prisma.attachment.findMany({
      where: { transactionId: c.req.param("id"), userId: c.var.user.id },
      select: ATTACHMENT_SELECT,
      orderBy: { createdAt: "asc" },
    });
    return c.json(attachments);
  })

  /** Sube uno o varios archivos (multipart, campo "files") */
  .post("/:id/attachments", async (c) => {
    try {
      let form: FormData;
      try {
        form = await c.req.formData();
      } catch {
        return c.json({ error: "Envía los archivos como multipart/form-data" }, 400);
      }
      const files = form.getAll("files").filter((f): f is File => f instanceof File);
      if (files.length === 0) return c.json({ error: "No se recibió ningún archivo" }, 400);
      // Rechazar por tamaño antes de leer el archivo en memoria
      if (files.some((f) => f.size > MAX_ATTACHMENT_BYTES)) {
        return c.json({ error: "Un archivo pasa de 10 MB" }, 413);
      }

      const saved = await saveAttachments({
        userId: c.var.user.id,
        transactionId: c.req.param("id"),
        files: await Promise.all(
          files.map(async (f) => ({ name: f.name, data: Buffer.from(await f.arrayBuffer()) }))
        ),
      });
      return c.json(saved, 201);
    } catch (error) {
      if (error instanceof AttachmentError) return c.json({ error: error.message }, error.status);
      console.error("Upload attachment error:", error);
      return c.json({ error: "Error al subir el archivo" }, 500);
    }
  });

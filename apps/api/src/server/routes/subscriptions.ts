import { Hono } from "hono";
import { z } from "zod";
import { prisma } from "@finanzas/api/lib/db";
import { archivedError } from "@finanzas/api/lib/accounts";
import { getPaidSubscriptionIds, isValidSubscriptionCategory } from "@finanzas/api/lib/subscriptions";
import { chargeDueSubscriptions } from "@finanzas/api/lib/subscription-charges";
import { allowedCurrencies } from "@finanzas/shared/currencies";
import { pastChargeThisMonth } from "@finanzas/shared/past-charge";
import { getSubscriptions } from "@finanzas/api/lib/queries/subscriptions";
import type { AppEnv } from "../env";
import { requireUser } from "../middleware/session";
import { jsonBody } from "../validate";

const createSchema = z
  .object({
    name: z.string().min(1),
    amount: z.number().positive(),
    // Sin moneda: la de la cuenta
    currency: z.string().length(3).optional(),
    billingDay: z.number().int().min(1).max(31),
    frequency: z.enum(["MONTHLY", "YEARLY"]).default("MONTHLY"),
    billingMonth: z.number().int().min(1).max(12).nullable().optional(),
    categoryId: z.string().nullable().optional(),
    isActive: z.boolean().optional(),
    accountId: z.string(),
    // Ya se pagó este mes: registra el gasto en la fecha de cobro que pasó
    chargeThisMonth: z.boolean().optional(),
  })
  // Las anuales necesitan su mes de cobro
  .refine((d) => d.frequency === "MONTHLY" || d.billingMonth, {
    path: ["billingMonth"],
  });

const updateSchema = z.object({
  name: z.string().min(1).optional(),
  amount: z.number().positive().optional(),
  currency: z.string().length(3).optional(),
  billingDay: z.number().int().min(1).max(31).optional(),
  frequency: z.enum(["MONTHLY", "YEARLY"]).optional(),
  billingMonth: z.number().int().min(1).max(12).nullable().optional(),
  categoryId: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  accountId: z.string().optional(),
  chargeThisMonth: z.boolean().optional(),
});

const ACCOUNT_NOT_FOUND = { error: "Cuenta no encontrada" };
const INVALID_CATEGORY = { error: "Elige una subcategoría de gasto" };

function currencyNotAllowed(currency: string) {
  return { error: `Agrega ${currency} a tus monedas en Mi perfil para usarla` };
}

export const subscriptions = new Hono<AppEnv>()
  .use(requireUser)

  .get("/", async (c) => c.json(await getSubscriptions(c.var.user)))

  .post("/", jsonBody(createSchema), async (c) => {
    const user = c.var.user;
    const data = c.req.valid("json");
    try {
      const account = await prisma.account.findFirst({
        where: { id: data.accountId, userId: user.id },
      });
      if (!account) return c.json(ACCOUNT_NOT_FOUND, 404);
      if (account.archivedAt) return c.json({ error: archivedError(account) }, 400);

      const currency = data.currency ?? account.currency;
      if (currency !== account.currency && !allowedCurrencies(user).includes(currency)) {
        return c.json(currencyNotAllowed(currency), 400);
      }

      const categoryId = data.categoryId ?? null;
      if (!(await isValidSubscriptionCategory(user.id, categoryId))) {
        return c.json(INVALID_CATEGORY, 400);
      }

      const billingMonth = data.frequency === "YEARLY" ? (data.billingMonth ?? null) : null;
      const sub = await prisma.subscription.create({
        data: {
          userId: user.id,
          name: data.name,
          amount: data.amount,
          currency,
          billingDay: data.billingDay,
          frequency: data.frequency,
          billingMonth,
          categoryId,
          isActive: data.isActive ?? true,
          accountId: data.accountId,
          // Con una fecha pasada, chargeDueSubscriptions la registra
          nextChargeAt: data.chargeThisMonth ? pastChargeThisMonth({ ...data, billingMonth }) : null,
        },
      });
      // Si el cobro es hoy, se registra ya
      await chargeDueSubscriptions(user.id);
      return c.json(sub, 201);
    } catch (error) {
      console.error("Create sub error:", error);
      return c.json({ error: "Error al crear" }, 500);
    }
  })

  .patch("/:id", jsonBody(updateSchema), async (c) => {
    const user = c.var.user;
    const id = c.req.param("id");
    const { chargeThisMonth, ...data } = c.req.valid("json");
    try {
      const existing = await prisma.subscription.findFirst({ where: { id, userId: user.id } });
      if (!existing) return c.json({ error: "No encontrado" }, 404);

      const account = await prisma.account.findFirst({
        where: { id: data.accountId ?? existing.accountId, userId: user.id },
      });
      if (!account) return c.json(ACCOUNT_NOT_FOUND, 404);
      // Una inactiva de una cuenta archivada se puede editar, pero no activar
      if (account.archivedAt && (account.id !== existing.accountId || (data.isActive ?? existing.isActive))) {
        return c.json({ error: archivedError(account) }, 400);
      }

      const currency = data.currency;
      if (
        currency !== undefined &&
        currency !== account.currency &&
        currency !== existing.currency &&
        !allowedCurrencies(user).includes(currency)
      ) {
        return c.json(currencyNotAllowed(currency), 400);
      }
      if (
        data.categoryId !== undefined &&
        // Las que ya estaban asignadas a una principal se pueden seguir guardando
        data.categoryId !== existing.categoryId &&
        !(await isValidSubscriptionCategory(user.id, data.categoryId))
      ) {
        return c.json(INVALID_CATEGORY, 400);
      }

      const frequency = data.frequency ?? existing.frequency;
      const billingMonth =
        frequency === "YEARLY"
          ? data.billingMonth !== undefined
            ? data.billingMonth
            : existing.billingMonth
          : null;
      if (frequency === "YEARLY" && !billingMonth) {
        return c.json({ error: "Elige el mes de cobro" }, 400);
      }

      // Si cambia cuándo se cobra o se reactiva, el próximo cobro se recalcula
      // desde hoy (sin cobrar las fechas que pasaron mientras tanto)
      const reschedule =
        frequency !== existing.frequency ||
        billingMonth !== existing.billingMonth ||
        (data.billingDay !== undefined && data.billingDay !== existing.billingDay) ||
        (data.isActive === true && !existing.isActive);

      const pastCharge =
        chargeThisMonth && (data.isActive ?? existing.isActive) && !(await getPaidSubscriptionIds(user.id)).has(id)
          ? pastChargeThisMonth({ frequency, billingMonth, billingDay: data.billingDay ?? existing.billingDay })
          : null;

      const sub = await prisma.subscription.update({
        where: { id },
        data: {
          ...data,
          frequency,
          billingMonth,
          ...((reschedule || pastCharge) && { nextChargeAt: pastCharge }),
        },
      });
      if (reschedule || pastCharge) await chargeDueSubscriptions(user.id);
      return c.json(sub);
    } catch (error) {
      console.error("Update sub error:", error);
      return c.json({ error: "Error al actualizar" }, 500);
    }
  })

  .delete("/:id", async (c) => {
    const id = c.req.param("id");
    try {
      const existing = await prisma.subscription.findFirst({
        where: { id, userId: c.var.user.id },
      });
      if (!existing) return c.json({ error: "No encontrado" }, 404);
      await prisma.subscription.delete({ where: { id } });
      return c.json({ ok: true });
    } catch (error) {
      console.error("Delete sub error:", error);
      return c.json({ error: "Error al eliminar" }, 500);
    }
  });

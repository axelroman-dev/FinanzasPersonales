import type { SessionUser } from "@finanzas/api/lib/auth";
import { prisma } from "@finanzas/api/lib/db";
import { calculateBalance } from "@finanzas/api/lib/balance";
import { firstDueOnOrAfter, isDueInMonth } from "@finanzas/api/lib/subscription-schedule";
import { getSubscriptionPayments, summarizeSubscriptions } from "@finanzas/api/lib/subscriptions";
import { chargeDueSubscriptions } from "@finanzas/api/lib/subscription-charges";
import { getUserConverter } from "@finanzas/api/lib/exchange-rates";
import { ratesInfo } from "@finanzas/shared/converter";

export type SubscriptionDTO = {
  id: string;
  name: string;
  amount: number;
  currency: string;
  frequency: "MONTHLY" | "YEARLY";
  billingDay: number;
  billingMonth: number | null;
  isActive: boolean;
  accountId: string;
  accountName: string;
  accountCurrency: string;
  categoryId: string | null;
  /** "Padre › Hija" o solo el nombre */
  categoryLabel: string | null;
  /** null si está inactiva; si no, el próximo cobro por registrar */
  nextChargeAt: string | null;
  /** Estado de este mes; null si no le toca cobro este mes */
  monthStatus: "PAID" | "PENDING" | null;
  /** Cuándo se cobró este mes; null si no se ha cobrado */
  paidAt: string | null;
  /** Cuántas monedas de la cuenta vale 1 de la suscripción hoy; null si falta la tasa */
  accountRate: number | null;
};

/**
 * Suscripciones con los totales del mes. Antes registra los cobros que ya
 * tocan, igual que hacía la página: así lo que se ve está al día.
 */
export async function getSubscriptions(user: SessionUser) {
  await chargeDueSubscriptions(user.id);
  const converter = await getUserConverter(user);
  const [subscriptions, balance, payments] = await Promise.all([
    prisma.subscription.findMany({
      where: { userId: user.id },
      orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
      include: {
        account: { select: { name: true, currency: true } },
        category: { select: { name: true, parent: { select: { name: true } } } },
      },
    }),
    calculateBalance(user.id, converter),
    getSubscriptionPayments(user.id),
  ]);

  const now = new Date();
  const summary = summarizeSubscriptions(
    subscriptions.map((s) => ({
      ...s,
      amount: converter.toBase(Number(s.amount), s.currency),
    })),
    new Set(payments.keys()),
    now
  );

  const items: SubscriptionDTO[] = subscriptions.map((s) => ({
    id: s.id,
    name: s.name,
    amount: Number(s.amount),
    currency: s.currency,
    frequency: s.frequency,
    billingDay: s.billingDay,
    billingMonth: s.billingMonth,
    isActive: s.isActive,
    accountId: s.accountId,
    accountName: s.account.name,
    accountCurrency: s.account.currency,
    categoryId: s.categoryId,
    categoryLabel: s.category
      ? `${s.category.parent ? `${s.category.parent.name} › ` : ""}${s.category.name}`
      : null,
    nextChargeAt: s.isActive
      ? (s.nextChargeAt ?? firstDueOnOrAfter(s, now)).toISOString()
      : null,
    monthStatus: !s.isActive || !isDueInMonth(s, now) ? null : payments.has(s.id) ? "PAID" : "PENDING",
    paidAt: payments.get(s.id)?.toISOString() ?? null,
    accountRate: converter.rate(s.currency, s.account.currency),
  }));

  return {
    subscriptions: items,
    summary,
    realBalance: balance.realBalance,
    rates: ratesInfo(converter),
  };
}

export type SubscriptionsDTO = Awaited<ReturnType<typeof getSubscriptions>>;

import { prisma } from "@finanzas/api/lib/db";
import { nextOccurrence } from "@finanzas/shared/credit-dates";
import { INTERNAL_CATEGORIES, excludeInternal } from "@finanzas/api/lib/internal-categories";
import { excludeInstallments } from "@finanzas/api/lib/msi-installments";
import { adjustmentsNet } from "@finanzas/api/lib/transaction-balance";
import { getPaidSubscriptionIds, summarizeSubscriptions } from "@finanzas/api/lib/subscriptions";
import type { Converter } from "@finanzas/shared/converter";
import { ACCOUNT_TYPE_ORDER, type AccountType } from "@finanzas/shared/account-types";

/** Todos los montos van convertidos a la moneda principal del usuario */
export type BalanceSummary = {
  // Total dinero en cuentas que cuentan al balance
  cashAvailable: number;
  // Deuda usada en tarjetas de crédito
  creditUsed: number;
  // Suscripciones activas aún sin pagar este mes (las pagadas ya bajaron el
  // saldo de su cuenta: restarlas otra vez las contaría dos veces)
  subscriptionsPending: number;
  // Mensualidades MSI de este mes. Informativo: ya son parte de creditUsed
  msiMonthlyTotal: number;
  // Balance real final
  realBalance: number;
  // Porcentaje de uso global de crédito (0-100)
  creditUsagePercent: number;
  // Subtotales por tipo de cuenta
  accountSubtotals: Record<string, number>;
  // Los tipos de los que hay cuentas: cuántas son (y cuántas de esas están
  // archivadas), su subtotal y en qué otras
  // monedas están
  accountTypes: { type: AccountType; count: number; archived: number; subtotal: number; currencies: string[] }[];
};

export async function calculateBalance(
  userId: string,
  converter: Converter
): Promise<BalanceSummary> {
  // Las archivadas siguen contando mientras tengan saldo
  const accounts = await prisma.account.findMany({
    where: { userId, OR: [{ archivedAt: null }, { balance: { not: 0 } }] },
  });

  let cashAvailable = 0;
  let creditUsed = 0;
  let totalCreditLimit = 0;
  const accountSubtotals: Record<string, number> = Object.fromEntries(ACCOUNT_TYPE_ORDER.map((type) => [type, 0]));

  for (const acc of accounts) {
    const bal = converter.toBase(Number(acc.balance), acc.currency);
    const limit = acc.creditLimit ? converter.toBase(Number(acc.creditLimit), acc.currency) : 0;

    if (acc.type === "CREDIT") {
      // Para crédito: balance = deuda usada (lo que se debe)
      creditUsed += bal;
      totalCreditLimit += limit;
      accountSubtotals.CREDIT += bal;
    } else {
      accountSubtotals[acc.type] += bal;
      if (acc.includeInBalance) {
        cashAvailable += bal;
      }
    }
  }

  // Suscripciones pendientes del mes
  const [activeSubs, paidSubIds] = await Promise.all([
    prisma.subscription.findMany({
      where: { userId, isActive: true },
      select: {
        id: true,
        amount: true,
        isActive: true,
        frequency: true,
        billingDay: true,
        billingMonth: true,
        currency: true,
      },
    }),
    getPaidSubscriptionIds(userId),
  ]);
  const { pendingTotal: subscriptionsPending } = summarizeSubscriptions(
    activeSubs.map((s) => ({
      ...s,
      amount: converter.toBase(Number(s.amount), s.currency),
    })),
    paidSubIds
  );

  // MSI: mensualidades del mes actual. La compra completa ya está en la deuda
  // de la tarjeta, así que no se restan otra vez del balance
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

  // MSI hijos pendientes: transacciones con msiParentId y isMsi=true y date en el mes
  const msiInstallments = await prisma.transaction.findMany({
    where: {
      userId,
      isMsi: true,
      msiParentId: { not: null },
      date: {
        gte: startOfMonth,
        lte: endOfMonth,
      },
    },
    select: { amount: true, account: { select: { currency: true } } },
  });
  const msiMonthlyTotal = msiInstallments.reduce(
    (sum, t) => sum + converter.toBase(Number(t.amount), t.account.currency),
    0
  );

  const realBalance = cashAvailable - creditUsed - subscriptionsPending;

  const accountTypes = ACCOUNT_TYPE_ORDER.map((type) => {
    const list = accounts.filter((a) => a.type === type);
    return {
      type,
      count: list.length,
      archived: list.filter((a) => a.archivedAt).length,
      subtotal: accountSubtotals[type],
      currencies: [...new Set(list.map((a) => a.currency))].filter((c) => c !== converter.base).sort(),
    };
  }).filter((t) => t.count > 0);

  const creditUsagePercent =
    totalCreditLimit > 0 ? (creditUsed / totalCreditLimit) * 100 : 0;

  return {
    cashAvailable,
    creditUsed,
    subscriptionsPending,
    msiMonthlyTotal,
    realBalance,
    creditUsagePercent,
    accountSubtotals,
    accountTypes,
  };
}

// Próximos pagos/cortes de tarjetas en los próximos 30 días
export async function getUpcomingCreditEvents(userId: string) {
  const credits = await prisma.account.findMany({
    where: { userId, type: "CREDIT", archivedAt: null },
  });

  const events: Array<{
    accountId: string;
    accountName: string;
    type: "cutoff" | "payment";
    date: Date;
    daysUntil: number;
    /** Deuda total de la tarjeta, en su moneda (no es el pago del corte) */
    balance: number;
    currency: string;
  }> = [];

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  for (const acc of credits) {
    if (acc.cutoffDay) {
      const cutoffDate = nextOccurrence(acc.cutoffDay);
      const days = Math.ceil(
        (cutoffDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
      );
      if (days >= 0 && days <= 30) {
        events.push({
          accountId: acc.id,
          accountName: acc.name,
          type: "cutoff",
          date: cutoffDate,
          daysUntil: days,
          balance: Number(acc.balance),
          currency: acc.currency,
        });
      }
    }
    if (acc.paymentDay) {
      const payDate = nextOccurrence(acc.paymentDay);
      const days = Math.ceil(
        (payDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
      );
      if (days >= 0 && days <= 30) {
        events.push({
          accountId: acc.id,
          accountName: acc.name,
          type: "payment",
          date: payDate,
          daysUntil: days,
          balance: Number(acc.balance),
          currency: acc.currency,
        });
      }
    }
  }

  return events.sort((a, b) => a.daysUntil - b.daysUntil);
}

/** Ingresos y gastos reales: sin transferencias, ajustes ni mensualidades de MSI */
function incomeAndExpenses(userId: string, from: Date, to: Date) {
  return prisma.transaction.findMany({
    where: {
      userId,
      date: { gte: from, lte: to },
      type: { in: ["INCOME", "EXPENSE"] },
      ...excludeInternal,
      ...excludeInstallments,
    },
    select: {
      type: true,
      amount: true,
      date: true,
      account: { select: { currency: true } },
    },
  });
}

/** Total de ingresos y gastos entre dos fechas */
export async function getFlowTotals(userId: string, from: Date, to: Date, converter: Converter) {
  const totals = { income: 0, expense: 0 };
  for (const tx of await incomeAndExpenses(userId, from, to)) {
    totals[tx.type === "INCOME" ? "income" : "expense"] += converter.toBase(Number(tx.amount), tx.account.currency);
  }
  return totals;
}

// Flujo del mes (ingresos vs gastos) por día
export async function getMonthlyFlow(userId: string, converter: Converter) {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

  const txs = await incomeAndExpenses(userId, startOfMonth, endOfMonth);

  // Agrupar por día
  const daysInMonth = endOfMonth.getDate();
  const flow: Array<{ day: number; income: number; expense: number }> = [];
  for (let d = 1; d <= daysInMonth; d++) {
    flow.push({ day: d, income: 0, expense: 0 });
  }

  for (const tx of txs) {
    const day = tx.date.getDate();
    const idx = day - 1;
    const amount = converter.toBase(Number(tx.amount), tx.account.currency);
    if (tx.type === "INCOME") {
      flow[idx].income += amount;
    } else {
      flow[idx].expense += amount;
    }
  }

  // Acumulado
  let incomeCum = 0;
  let expenseCum = 0;
  const cumulative = flow.map((f) => {
    incomeCum += f.income;
    expenseCum += f.expense;
    return { day: f.day, income: f.income, expense: f.expense, incomeCum, expenseCum };
  });

  return cumulative;
}

/**
 * Dinero sin registrar en un periodo: el neto de los «Ajuste de cuenta», que
 * aparecen cuando se corrige a mano el balance de una cuenta. Negativo indica
 * gastos que no se registraron. No incluye el «Balance inicial».
 */
export async function getUnrecordedTotal(
  userId: string,
  from: Date,
  to: Date,
  converter: Converter
) {
  const adjustments = await prisma.transaction.findMany({
    where: {
      userId,
      date: { gte: from, lte: to },
      categoryRef: { kind: "INTERNAL", name: INTERNAL_CATEGORIES.ADJUSTMENT },
    },
    select: { type: true, amount: true, account: { select: { currency: true } } },
  });
  const net = adjustmentsNet(
    adjustments.map((a) => ({
      type: a.type,
      amount: converter.toBase(Number(a.amount), a.account.currency),
    }))
  );
  return { net, count: adjustments.length };
}

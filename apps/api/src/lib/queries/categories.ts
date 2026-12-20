import type { SessionUser } from "@finanzas/api/lib/auth";
import { getMonthlyTotalsByRoot } from "@finanzas/api/lib/categories";
import { prisma } from "@finanzas/api/lib/db";
import { getUserConverter } from "@finanzas/api/lib/exchange-rates";
import { excludeInternal } from "@finanzas/api/lib/internal-categories";
import { samePeriodLastMonth } from "@finanzas/api/lib/month-period";
import { excludeInstallments } from "@finanzas/api/lib/msi-installments";
import type { Converter } from "@finanzas/shared/converter";

export type SubcategoryMonthStat = {
  subcategoryId: string;
  subcategoryName: string;
  color: string | null;
  parentId: string | null;
  count: number;
  total: number;
  byType: { INCOME: number; EXPENSE: number };
};

/** El mes de una categoría principal: sus gastos, o sus ingresos si es de ingreso */
export type CategoryMonthSummary = {
  total: number;
  count: number;
  /** Los mismos días del mes anterior */
  previous: number;
  /** Promedio de los 3 meses anteriores, o de los que haya; null si no hay */
  average: number | null;
};

const AVERAGE_MONTHS = 3;

async function getMonthSummaries(userId: string, converter: Converter, now: Date) {
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
  const lastMonth = samePeriodLastMonth(now);
  const counted = {
    userId,
    type: { in: ["INCOME", "EXPENSE"] as ("INCOME" | "EXPENSE")[] },
    ...excludeInstallments,
    ...excludeInternal,
  };
  const [txs, oldest] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        ...counted,
        date: { gte: new Date(now.getFullYear(), now.getMonth() - AVERAGE_MONTHS, 1), lte: end },
      },
      select: {
        type: true,
        amount: true,
        date: true,
        account: { select: { currency: true } },
        categoryRef: { select: { id: true, kind: true, parentId: true } },
      },
    }),
    prisma.transaction.aggregate({ where: counted, _min: { date: true } }),
  ]);

  // Quien empezó hace un mes no divide entre tres
  const first = oldest._min.date;
  const history = first
    ? (now.getFullYear() - first.getFullYear()) * 12 + now.getMonth() - first.getMonth()
    : 0;
  const months = Math.min(Math.max(history, 0), AVERAGE_MONTHS);

  const totals = { INCOME: 0, EXPENSE: 0 };
  const roots = new Map<string, { total: number; count: number; previous: number; before: number }>();
  for (const tx of txs) {
    const type = tx.type as "INCOME" | "EXPENSE";
    const amount = converter.toBase(Number(tx.amount), tx.account.currency);
    const isThisMonth = tx.date >= start;
    if (isThisMonth) totals[type] += amount;

    const category = tx.categoryRef;
    // Como en Reportes, un gasto no resta de una categoría de ingreso
    if (!category || category.kind !== type) continue;
    const id = category.parentId ?? category.id;
    const root = roots.get(id) ?? { total: 0, count: 0, previous: 0, before: 0 };
    roots.set(id, root);
    if (isThisMonth) {
      root.total += amount;
      root.count += 1;
    } else {
      root.before += amount;
      if (tx.date >= lastMonth.from && tx.date <= lastMonth.to) root.previous += amount;
    }
  }

  const summaries: Record<string, CategoryMonthSummary> = {};
  for (const [id, { before, ...root }] of roots) {
    summaries[id] = { ...root, average: months > 0 ? before / months : null };
  }
  return { totals, summaries };
}

/**
 * Totales del mes en curso (hora del servidor) en la moneda principal: por
 * categoría raíz y por subcategoría, de mayor a menor
 */
export async function getCategoryMonthTotals(user: SessionUser) {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
  const converter = await getUserConverter(user);
  const [totals, month] = await Promise.all([
    getMonthlyTotalsByRoot({ userId: user.id, from, to, converter }),
    getMonthSummaries(user.id, converter, now),
  ]);

  const bySubcategory: SubcategoryMonthStat[] = Array.from(totals.bySubcategory.entries())
    .map(([id, v]) => ({
      subcategoryId: id,
      subcategoryName: v.name,
      color: v.color,
      parentId: v.parentId,
      count: v.count,
      total: v.total,
      byType: v.byType,
    }))
    .sort((a, b) => b.total - a.total);

  return {
    byParent: Object.fromEntries(totals.byParent) as Record<string, number>,
    bySubcategory,
    /** Todo lo gastado e ingresado en el mes, también sin categoría */
    totals: month.totals,
    /** Por categoría principal; falta la que no tiene movimientos recientes */
    summaries: month.summaries,
    /** El mes en curso en el servidor */
    period: { year: now.getFullYear(), month: now.getMonth() + 1 },
  };
}

export type CategoryMonthTotalsDTO = Awaited<ReturnType<typeof getCategoryMonthTotals>>;

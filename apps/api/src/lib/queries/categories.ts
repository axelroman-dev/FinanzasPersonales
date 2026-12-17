import type { SessionUser } from "@finanzas/api/lib/auth";
import { getMonthlyTotalsByRoot } from "@finanzas/api/lib/categories";
import { getUserConverter } from "@finanzas/api/lib/exchange-rates";

export type SubcategoryMonthStat = {
  subcategoryId: string;
  subcategoryName: string;
  color: string | null;
  parentId: string | null;
  count: number;
  total: number;
  byType: { INCOME: number; EXPENSE: number };
};

/**
 * Totales del mes en curso (hora del servidor) en la moneda principal: por
 * categoría raíz y por subcategoría, de mayor a menor
 */
export async function getCategoryMonthTotals(user: SessionUser) {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
  const totals = await getMonthlyTotalsByRoot({
    userId: user.id,
    from,
    to,
    converter: await getUserConverter(user),
  });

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
  };
}

export type CategoryMonthTotalsDTO = Awaited<ReturnType<typeof getCategoryMonthTotals>>;

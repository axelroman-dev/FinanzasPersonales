import type { SessionUser } from "@/lib/auth";
import { getCategoryTotals } from "@/lib/categories";
import { getUnrecordedTotal } from "@/lib/balance";
import { getUserConverter } from "@/lib/exchange-rates";
import { ratesInfo } from "@/lib/converter";

/**
 * Totales por categoría entre dos fechas YYYY-MM-DD (días completos, hora
 * del servidor), en la moneda principal
 */
export async function getReport(user: SessionUser, fromStr: string, toStr: string) {
  const from = new Date(fromStr + "T00:00:00");
  const to = new Date(toStr + "T23:59:59.999");
  const converter = await getUserConverter(user);
  const [expenses, incomes, unrecorded] = await Promise.all([
    getCategoryTotals({ userId: user.id, type: "EXPENSE", from, to, converter }),
    getCategoryTotals({ userId: user.id, type: "INCOME", from, to, converter }),
    getUnrecordedTotal(user.id, from, to, converter),
  ]);
  return { expenses, incomes, unrecorded, rates: ratesInfo(converter) };
}

export type ReportDTO = Awaited<ReturnType<typeof getReport>>;

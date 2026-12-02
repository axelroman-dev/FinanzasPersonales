import { withUser } from "@/lib/api-route";
import { getCategoryMonthTotals } from "@/lib/queries/categories";

/** Totales del mes por categoría y subcategoría (página de Categorías) */
export async function GET() {
  return withUser(getCategoryMonthTotals);
}

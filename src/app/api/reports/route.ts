import { NextResponse } from "next/server";
import { withUser } from "@/lib/api-route";
import { getReport } from "@/lib/queries/reports";
import { dateParam } from "@/lib/search-params";

/** Reporte por categorías: ?from=YYYY-MM-DD&to=YYYY-MM-DD (ambas obligatorias) */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const from = dateParam(searchParams.get("from") ?? undefined);
  const to = dateParam(searchParams.get("to") ?? undefined);
  if (!from || !to) {
    return NextResponse.json({ error: "Fechas inválidas" }, { status: 400 });
  }
  return withUser((user) => getReport(user, from, to));
}

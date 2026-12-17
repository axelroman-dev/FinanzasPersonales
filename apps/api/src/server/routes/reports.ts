import { Hono } from "hono";
import { getDashboard } from "@finanzas/api/lib/queries/dashboard";
import { getReport } from "@finanzas/api/lib/queries/reports";
import { dateParam } from "@finanzas/shared/search-params";
import { getUserConverter } from "@finanzas/api/lib/exchange-rates";
import { toSnapshot } from "@finanzas/shared/converter";
import type { AppEnv } from "../env";
import { requireUser } from "../middleware/session";

/**
 * Lecturas de resumen: dashboard, reportes y tasas. Se monta en la raíz de la
 * API, así que requireUser va en cada ruta (con `.use` pediría sesión en
 * todo /api).
 */
export const reports = new Hono<AppEnv>()
  /** Balance real, flujo del mes y próximos eventos (página de inicio) */
  .get("/dashboard", requireUser, async (c) => c.json(await getDashboard(c.var.user)))

  /** Reporte por categorías: ?from=YYYY-MM-DD&to=YYYY-MM-DD (ambas obligatorias) */
  .get("/reports", requireUser, async (c) => {
    const from = dateParam(c.req.query("from"));
    const to = dateParam(c.req.query("to"));
    if (!from || !to) return c.json({ error: "Fechas inválidas" }, 400);
    return c.json(await getReport(c.var.user, from, to));
  })

  /** Tasas para convertir a la moneda principal (ver lib/converter) */
  .get("/rates", requireUser, async (c) =>
    c.json(toSnapshot(await getUserConverter(c.var.user)))
  );

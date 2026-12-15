import { createMiddleware } from "hono/factory";
import { allowedOrigins, corsHeaders } from "@/lib/cors";

/**
 * CORS para las apps nativas (ver lib/cors), igual que src/proxy.ts: responde
 * el preflight de un origen permitido y agrega los encabezados a cualquier
 * respuesta, errores incluidos. Aún no se monta: dentro de Next lo hace el
 * proxy. Es para el servidor propio (fases 4 y 5 del plan de migración).
 */
export function cors(origins: () => string[] = allowedOrigins) {
  return createMiddleware(async (c, next) => {
    const headers = corsHeaders(c.req.header("origin") ?? null, origins());
    if (c.req.method === "OPTIONS" && headers) {
      return c.body(null, 204, headers);
    }
    await next();
    if (headers) for (const [k, v] of Object.entries(headers)) c.res.headers.set(k, v);
  });
}

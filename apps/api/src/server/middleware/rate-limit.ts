import { createMiddleware } from "hono/factory";
import { clientIp, createRateLimiter } from "@finanzas/api/lib/rate-limit";

/**
 * Límite de solicitudes por IP (ver lib/rate-limit): pasado el límite, 429 con
 * `error`. Cada llamada crea su propio contador, como cada route.ts de Next.
 */
export function limitByIp(limit: number, windowMs: number, error: string) {
  const limiter = createRateLimiter(limit, windowMs);
  return createMiddleware(async (c, next) => {
    if (!limiter.take(clientIp(c.req.raw))) return c.json({ error }, 429);
    await next();
  });
}

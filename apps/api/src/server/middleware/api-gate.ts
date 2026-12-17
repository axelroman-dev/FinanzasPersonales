import { createMiddleware } from "hono/factory";
import { bearerToken, verifyAccessToken } from "@finanzas/api/lib/access-token";
import { isAllowedDuringPasswordChange, isPublicApiPath } from "@finanzas/api/lib/api-access";

/**
 * Filtro de /api: rutas públicas, 401 sin sesión (o con un token inválido) y
 * 403 `MUST_CHANGE_PASSWORD` fuera de las rutas permitidas. Solo mira el
 * token: cada ruta vuelve a revisar la sesión contra la DB (requireUser).
 */
export function apiGate() {
  return createMiddleware(async (c, next) => {
    if (isPublicApiPath(c.req.path)) return next();

    const token = bearerToken(c.req.raw.headers);
    const claims = token ? await verifyAccessToken(token) : null;
    if (!claims) return c.json({ error: "Unauthorized" }, 401);
    if (claims.mustChangePassword && !isAllowedDuringPasswordChange(c.req.path)) {
      return c.json({ error: "Debes cambiar tu contraseña", code: "MUST_CHANGE_PASSWORD" }, 403);
    }
    await next();
  });
}

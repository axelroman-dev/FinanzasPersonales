import { createMiddleware } from "hono/factory";
import { bearerToken, verifyAccessToken } from "@/lib/access-token";
import { isAllowedDuringPasswordChange, isPublicApiPath } from "@/lib/api-access";

/** Lo que el filtro necesita saber de una sesión por cookie */
export type CookieSession = { mustChangePassword: boolean };

/**
 * El filtro de /api de src/proxy.ts: rutas públicas, 401 sin sesión (o con un
 * token inválido) y 403 `MUST_CHANGE_PASSWORD` fuera de las rutas permitidas.
 * Solo filtra: cada ruta vuelve a revisar la sesión contra la DB
 * (requireUser). Aún no se monta: dentro de Next lo hace el proxy.
 *
 * `cookieSession` lee la sesión web; mientras exista NextAuth (hasta la fase 3)
 * hay que pasársela, después la web también usa Bearer.
 */
export function apiGate({
  cookieSession = async () => null,
}: { cookieSession?: (headers: Headers) => Promise<CookieSession | null> } = {}) {
  return createMiddleware(async (c, next) => {
    if (isPublicApiPath(c.req.path)) return next();

    let session: CookieSession | null;
    const token = bearerToken(c.req.raw.headers);
    if (token) {
      const claims = await verifyAccessToken(token);
      if (!claims) return c.json({ error: "Unauthorized" }, 401);
      session = claims;
    } else {
      session = await cookieSession(c.req.raw.headers);
    }

    if (!session) return c.json({ error: "Unauthorized" }, 401);
    if (session.mustChangePassword && !isAllowedDuringPasswordChange(c.req.path)) {
      return c.json({ error: "Debes cambiar tu contraseña", code: "MUST_CHANGE_PASSWORD" }, 403);
    }
    await next();
  });
}

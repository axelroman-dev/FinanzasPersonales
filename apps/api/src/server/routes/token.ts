import { Hono, type Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import { verifyCredentials } from "@finanzas/api/lib/credentials";
import {
  REFRESH_TOKEN_TTL_MS,
  revokeRefreshToken,
  rotateRefreshToken,
  startTokenSession,
  type TokenPair,
} from "@finanzas/api/lib/refresh-tokens";
import { clientIp, createRateLimiter } from "@finanzas/api/lib/rate-limit";
import { REFRESH_COOKIE, REFRESH_COOKIE_PATH, WEB_SESSION_HEADER } from "@finanzas/shared/web-session";
import type { AppEnv } from "../env";
import { jsonBody } from "../validate";

/**
 * Sesión con tokens: correo y contraseña a cambio de un access token y un
 * refresh token, su renovación y el cierre de sesión. Son rutas públicas (ver
 * lib/api-access).
 *
 * - **Apps nativas:** el refresh token va y viene en el cuerpo.
 * - **Web** (con el encabezado WEB_SESSION_HEADER): el refresh token va en una
 *   cookie httpOnly limitada a /api/token y nunca en el cuerpo, así el
 *   JavaScript de la página no lo ve. Ver lib/web-session.
 */

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({ refreshToken: z.string().min(1).max(200) });

// Por IP y correo: frena a quien prueba contraseñas sin bloquear a toda una
// red. Va después de validar el body porque la clave lleva el correo.
const loginLimiter = createRateLimiter(10, 15 * 60 * 1000);

const SESSION_EXPIRED = "Sesión vencida";

function isWeb(c: Context<AppEnv>): boolean {
  return c.req.header(WEB_SESSION_HEADER) === "1";
}

/** Detrás de un proxy inverso con HTTPS, el protocolo llega en X-Forwarded-Proto */
function isHttps(c: Context<AppEnv>): boolean {
  const forwarded = c.req.header("x-forwarded-proto")?.split(",")[0]?.trim();
  return (forwarded ?? new URL(c.req.url).protocol.replace(":", "")) === "https";
}

/** Web: guarda el refresh token en la cookie y responde solo el access token */
function webPair(c: Context<AppEnv>, pair: TokenPair) {
  setCookie(c, REFRESH_COOKIE, pair.refreshToken, {
    httpOnly: true,
    secure: isHttps(c),
    sameSite: "Strict",
    path: REFRESH_COOKIE_PATH,
    maxAge: Math.floor(REFRESH_TOKEN_TTL_MS / 1000),
  });
  return c.json({ accessToken: pair.accessToken, expiresIn: pair.expiresIn });
}

function clearWebCookie(c: Context<AppEnv>) {
  deleteCookie(c, REFRESH_COOKIE, { path: REFRESH_COOKIE_PATH, secure: isHttps(c) });
}

export const token = new Hono<AppEnv>()
  .post("/", jsonBody(loginSchema), async (c) => {
    const { email, password } = c.req.valid("json");
    if (!loginLimiter.take(`${clientIp(c.req.raw)}:${email.toLowerCase()}`)) {
      return c.json({ error: "Demasiados intentos. Espera unos minutos." }, 429);
    }

    const result = await verifyCredentials(email, password);
    if (!result.ok) {
      return c.json(
        { error: result.reason === "inactive" ? "Cuenta desactivada" : "Credenciales inválidas" },
        401
      );
    }
    const pair = await startTokenSession(result.user, c.req.header("user-agent") ?? null);
    return isWeb(c) ? webPair(c, pair) : c.json(pair);
  })

  /** Cambia un refresh token por un par nuevo; el anterior deja de valer */
  .post("/refresh", async (c, next) => {
    if (!isWeb(c)) return next();
    const refreshToken = getCookie(c, REFRESH_COOKIE);
    if (!refreshToken) return c.json({ error: SESSION_EXPIRED }, 401);
    const result = await rotateRefreshToken(refreshToken, c.req.header("user-agent") ?? null);
    if (!result.ok) {
      clearWebCookie(c);
      return c.json({ error: SESSION_EXPIRED }, 401);
    }
    return webPair(c, result.pair);
  })
  .post("/refresh", jsonBody(refreshSchema), async (c) => {
    const result = await rotateRefreshToken(
      c.req.valid("json").refreshToken,
      c.req.header("user-agent") ?? null
    );
    // Sin detalles: el cliente solo necesita saber que debe volver a iniciar sesión
    if (!result.ok) return c.json({ error: SESSION_EXPIRED }, 401);
    return c.json(result.pair);
  })

  /** Cierre de sesión. Responde igual exista o no el token */
  .post("/revoke", async (c, next) => {
    if (!isWeb(c)) return next();
    const refreshToken = getCookie(c, REFRESH_COOKIE);
    if (refreshToken) await revokeRefreshToken(refreshToken);
    clearWebCookie(c);
    return c.json({ ok: true });
  })
  .post("/revoke", jsonBody(refreshSchema), async (c) => {
    await revokeRefreshToken(c.req.valid("json").refreshToken);
    return c.json({ ok: true });
  });

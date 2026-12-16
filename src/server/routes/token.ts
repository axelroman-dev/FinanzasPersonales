import { Hono } from "hono";
import { z } from "zod";
import { verifyCredentials } from "@/lib/credentials";
import { revokeRefreshToken, rotateRefreshToken, startTokenSession } from "@/lib/refresh-tokens";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import type { AppEnv } from "../env";
import { jsonBody } from "../validate";

/**
 * Sesión de las apps nativas (Tauri): correo y contraseña a cambio de un
 * access token y un refresh token, su renovación y el cierre de sesión. Son
 * rutas públicas (ver lib/api-access). La web sigue con la cookie de NextAuth.
 */

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({ refreshToken: z.string().min(1).max(200) });

// Por IP y correo: frena a quien prueba contraseñas sin bloquear a toda una
// red. Va después de validar el body porque la clave lleva el correo.
const loginLimiter = createRateLimiter(10, 15 * 60 * 1000);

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
    return c.json(await startTokenSession(result.user, c.req.header("user-agent") ?? null));
  })

  /** Cambia un refresh token por un par nuevo; el anterior deja de valer */
  .post("/refresh", jsonBody(refreshSchema), async (c) => {
    const result = await rotateRefreshToken(
      c.req.valid("json").refreshToken,
      c.req.header("user-agent") ?? null
    );
    // Sin detalles: el cliente solo necesita saber que debe volver a iniciar sesión
    if (!result.ok) return c.json({ error: "Sesión vencida" }, 401);
    return c.json(result.pair);
  })

  /** Cierre de sesión. Responde igual exista o no el token */
  .post("/revoke", jsonBody(refreshSchema), async (c) => {
    await revokeRefreshToken(c.req.valid("json").refreshToken);
    return c.json({ ok: true });
  });

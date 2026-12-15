import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import { userFromHeaders, type SessionUser } from "@/lib/auth";
import type { AppEnv } from "../env";

/**
 * Usuario de la sesión de esta petición (cookie de la web o token Bearer),
 * consultado una sola vez por petición aunque lo pidan varios middlewares.
 */
export async function currentUser(c: Context<AppEnv>): Promise<SessionUser | null> {
  const cached = c.get("sessionUser");
  if (cached !== undefined) return cached;
  const user = await userFromHeaders(c.req.raw.headers);
  c.set("sessionUser", user);
  return user;
}

/** Sin sesión válida: 401 en JSON (igual que withUser en lib/api-route) */
export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  const user = await currentUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  c.set("user", user);
  await next();
});

/** Como requireUser, pero solo administradores: 403 para los demás */
export const requireAdmin = createMiddleware<AppEnv>(async (c, next) => {
  const user = await currentUser(c);
  if (!user) return c.json({ error: "Unauthorized" }, 401);
  if (user.role !== "ADMIN") return c.json({ error: "Forbidden" }, 403);
  c.set("user", user);
  await next();
});

import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@finanzas/api/lib/db";
import { getPublicConfig } from "@finanzas/api/lib/queries/public-config";
import { getRegistrationConfig } from "@finanzas/api/lib/admin";
import { seedDefaultCategories } from "@finanzas/api/lib/categories";
import { mailEnabled } from "@finanzas/api/lib/mail/config";
import { resendCode, startRegistration, verifyRegistration } from "@finanzas/api/lib/registration";
import { isSystemAdmin } from "@finanzas/api/lib/system-admin";
import { sendPasswordResetLink } from "@finanzas/api/lib/mail/links";
import { notifyPasswordChanged } from "@finanzas/api/lib/mail/notices";
import { consumeAuthToken, countRecentAuthTokens, findValidAuthToken } from "@finanzas/api/lib/auth-tokens";
import type { AppEnv } from "../env";
import { limitByIp } from "../middleware/rate-limit";
import { jsonBody } from "../validate";

const HOUR = 60 * 60 * 1000;
const TOO_MANY_ATTEMPTS = "Demasiados intentos. Intenta de nuevo más tarde.";
const TOO_MANY_REQUESTS = "Demasiadas solicitudes. Intenta de nuevo más tarde.";
const SHORT_PASSWORD = () => "La contraseña debe tener al menos 8 caracteres";

const registerSchema = z.object({
  name: z.string().min(1).max(100),
  email: z.string().email(),
  password: z.string().min(8).max(100),
});

const verifySchema = z.object({
  email: z.string().trim().email("Correo no válido"),
  code: z.string().trim().regex(/^\d{6}$/, "El código tiene 6 dígitos"),
});

const emailSchema = z.object({ email: z.string().trim().email() });

const tokenPasswordSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8).max(100),
});

/** Con el registro cerrado: 403 (después del límite de intentos, antes del body) */
const registrationOpen = createMiddleware(async (c, next) => {
  if (!(await getRegistrationConfig())) return c.json({ error: "Registro deshabilitado" }, 403);
  await next();
});

// Por IP: frena a quien prueba muchos correos; por usuario se cuentan los enlaces
const MAX_RESETS_PER_USER_PER_HOUR = 3;

/**
 * Rutas sin sesión (ver lib/api-access): configuración de las páginas
 * públicas, registro, recuperar la contraseña y aceptar una invitación. Se
 * montan en la raíz de la API.
 */
export const publicRoutes = new Hono<AppEnv>()
  /** Opciones de las páginas sin sesión: es público a propósito */
  .get("/public/config", async (c) => c.json(await getPublicConfig()))

  /**
   * Con correo configurado manda un código para confirmar el correo (la cuenta
   * se crea en /register/verify); sin correo, crea la cuenta directo.
   */
  .post(
    "/register",
    limitByIp(10, HOUR, TOO_MANY_ATTEMPTS),
    registrationOpen,
    jsonBody(registerSchema),
    async (c) => {
      const { name, email, password } = c.req.valid("json");
      try {
        if (mailEnabled()) {
          const started = await startRegistration({ name, email, password });
          if (!started.ok) return c.json({ error: started.error }, started.status);
          return c.json({ ok: true, verify: true });
        }

        const existing = await prisma.user.findUnique({ where: { email } });
        if (existing) return c.json({ error: "Ya existe una cuenta con ese email" }, 409);

        const user = await prisma.user.create({
          data: {
            name,
            email,
            passwordHash: await bcrypt.hash(password, 10),
            role: "USER",
            isActive: true,
          },
        });
        await seedDefaultCategories(user.id);
        return c.json({ ok: true });
      } catch (error) {
        console.error("Error en register:", error);
        return c.json({ error: "Error interno del servidor" }, 500);
      }
    }
  )

  /** Confirma el código y crea la cuenta */
  .post(
    "/register/verify",
    limitByIp(30, HOUR, TOO_MANY_ATTEMPTS),
    registrationOpen,
    jsonBody(verifySchema, { error: (issues) => issues[0]?.message ?? "Datos inválidos" }),
    async (c) => {
      const { email, code } = c.req.valid("json");
      const result = await verifyRegistration(email, code);
      if (!result.ok) return c.json({ error: result.error }, result.status);
      return c.json({ ok: true });
    }
  )

  /** Manda otro código al registro pendiente */
  .post(
    "/register/resend",
    limitByIp(10, HOUR, TOO_MANY_ATTEMPTS),
    registrationOpen,
    jsonBody(emailSchema),
    async (c) => {
      const result = await resendCode(c.req.valid("json").email);
      if (!result.ok) return c.json({ error: result.error }, result.status);
      return c.json({ ok: true });
    }
  )

  /**
   * Manda el enlace para restablecer la contraseña. Responde siempre lo mismo,
   * exista o no el correo, para no revelar quién tiene cuenta.
   */
  .post(
    "/password/forgot",
    createMiddleware(async (c, next) => {
      if (!mailEnabled()) {
        return c.json(
          { error: "La recuperación por correo no está disponible. Pide ayuda a un administrador." },
          503
        );
      }
      await next();
    }),
    limitByIp(10, HOUR, TOO_MANY_REQUESTS),
    jsonBody(emailSchema, { error: () => "Escribe un correo válido" }),
    async (c) => {
      const user = await prisma.user.findFirst({
        where: { email: { equals: c.req.valid("json").email, mode: "insensitive" } },
        select: { id: true, name: true, email: true, isActive: true },
      });

      // El admin del sistema no se restablece por correo (su contraseña vive en el .env)
      if (user && user.isActive && !isSystemAdmin(user)) {
        const since = new Date(Date.now() - HOUR);
        const recent = await countRecentAuthTokens(user.id, "PASSWORD_RESET", since);
        if (recent < MAX_RESETS_PER_USER_PER_HOUR) await sendPasswordResetLink(user);
      }
      return c.json({ ok: true });
    }
  )

  /** ?token=… — correo del enlace para el formulario (404 si no vale) */
  .get("/password/reset", async (c) => {
    const found = await findValidAuthToken(c.req.query("token") ?? "", "PASSWORD_RESET");
    if (!found) return c.json({ error: "Enlace no válido" }, 404);
    return c.json({ email: found.user.email });
  })

  /** Pone la contraseña nueva con un enlace válido */
  .post(
    "/password/reset",
    limitByIp(20, HOUR, TOO_MANY_REQUESTS),
    jsonBody(tokenPasswordSchema, { error: SHORT_PASSWORD }),
    async (c) => {
      const { token, password } = c.req.valid("json");
      const userId = await consumeAuthToken(token, "PASSWORD_RESET");
      if (!userId) {
        return c.json({ error: "El enlace no es válido o ya venció. Pide uno nuevo." }, 400);
      }
      const user = await prisma.user.update({
        where: { id: userId },
        data: {
          passwordHash: await bcrypt.hash(password, 10),
          mustChangePassword: false,
          // Cierra las sesiones abiertas en cualquier dispositivo
          passwordChangedAt: new Date(),
        },
        select: { name: true, email: true },
      });
      notifyPasswordChanged(user, "reset");
      return c.json({ ok: true });
    }
  )

  /** ?token=… — datos de la invitación para el formulario (404 si no vale) */
  .get("/invite/accept", async (c) => {
    const found = await findValidAuthToken(c.req.query("token") ?? "", "INVITE");
    if (!found || !found.user.isActive) return c.json({ error: "Invitación no válida" }, 404);
    return c.json({ name: found.user.name, email: found.user.email });
  })

  /** El invitado crea su contraseña y activa la cuenta */
  .post(
    "/invite/accept",
    limitByIp(20, HOUR, TOO_MANY_REQUESTS),
    jsonBody(tokenPasswordSchema, { error: SHORT_PASSWORD }),
    async (c) => {
      const { token, password } = c.req.valid("json");
      const userId = await consumeAuthToken(token, "INVITE");
      if (!userId) {
        return c.json(
          { error: "La invitación no es válida o ya venció. Pide al administrador que te la reenvíe." },
          400
        );
      }
      const user = await prisma.user.update({
        where: { id: userId },
        data: {
          passwordHash: await bcrypt.hash(password, 10),
          mustChangePassword: false,
          passwordChangedAt: new Date(),
        },
        select: { email: true },
      });
      // El email va de vuelta para iniciar sesión justo después
      return c.json({ ok: true, email: user.email });
    }
  );

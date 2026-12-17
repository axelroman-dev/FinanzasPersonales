import { Hono } from "hono";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@finanzas/api/lib/db";
import { setRegistrationConfig } from "@finanzas/api/lib/admin";
import { getAdminSettings, getAdminStats, getAdminUsers } from "@finanzas/api/lib/queries/admin";
import { getAvailableUpdate } from "@finanzas/api/lib/update-check";
import { dropMissingAttachments, exportAllData } from "@finanzas/api/lib/export-import";
import { backupZipStream } from "@finanzas/api/lib/backup-zip";
import { seedDefaultCategories } from "@finanzas/api/lib/categories";
import { isSystemAdmin } from "@finanzas/api/lib/system-admin";
import { deleteUserFiles } from "@finanzas/api/lib/attachments";
import { mailEnabled } from "@finanzas/api/lib/mail/config";
import { sendMail } from "@finanzas/api/lib/mail/send";
import { testEmail } from "@finanzas/api/lib/mail/templates";
import { sendInvite, sendPasswordResetLink } from "@finanzas/api/lib/mail/links";
import type { AppEnv } from "../env";
import { requireAdmin } from "../middleware/session";
import { jsonBody } from "../validate";

const registrationSchema = z.object({ allow: z.boolean() });

const mailTestSchema = z.object({ to: z.string().trim().email() });

/**
 * Sin `password`: invitación por correo (el usuario crea su contraseña desde
 * el enlace). Con `password`: contraseña temporal que debe cambiar al entrar,
 * para cuando no hay correo configurado o el admin lo prefiere.
 */
const createUserSchema = z.object({
  name: z.string().min(1).max(100),
  email: z.string().trim().email(),
  password: z.string().min(8).max(100).optional(),
  role: z.enum(["USER", "ADMIN"]).default("USER"),
});

const MAIL_DISABLED = { error: "El correo no está configurado" };

/**
 * Administración. Todas las rutas son solo para administradores: un usuario
 * normal recibe 403 (antes, varias respondían 500 o 307 porque el `try/catch`
 * atrapaba la redirección de requireAdmin).
 */
export const admin = new Hono<AppEnv>()
  .use(requireAdmin)

  .get("/stats", async (c) => c.json(await getAdminStats()))

  .get("/users", async (c) => c.json(await getAdminUsers(c.var.user)))

  .get("/settings", async (c) => c.json(await getAdminSettings(c.var.user)))

  /** Versión nueva disponible del servidor, o null (solo admins: ellos actualizan) */
  .get("/update", async (c) => c.json(await getAvailableUpdate()))

  .post("/settings/registration", jsonBody(registrationSchema), async (c) => {
    try {
      await setRegistrationConfig(c.req.valid("json").allow, c.var.user.id);
      return c.json({ ok: true });
    } catch (error) {
      console.error("Settings error:", error);
      return c.json({ error: "Error al guardar" }, 500);
    }
  })

  /** Manda un correo de prueba para revisar la configuración */
  .post("/mail-test", async (c) => {
    // Sin correo configurado no importa el body: se revisa primero
    if (!mailEnabled()) return c.json(MAIL_DISABLED, 400);
    const parsed = mailTestSchema.safeParse(await c.req.json().catch(() => ({})));
    if (!parsed.success) return c.json({ error: "Escribe un correo válido" }, 400);
    const result = await sendMail(parsed.data.to, testEmail({ name: c.var.user.name }));
    if (!result.ok) return c.json({ error: `No se pudo enviar: ${result.error}` }, 502);
    return c.json({ ok: true });
  })

  /** Respaldo global: zip con los datos de todos y los adjuntos */
  .get("/export", async (c) => {
    try {
      const { json, files } = await exportAllData();
      const filename = `finanzas-global-${new Date().toISOString().split("T")[0]}.zip`;
      const stream = backupZipStream(files, (missing) => {
        for (const u of json.users) dropMissingAttachments(u.data, missing);
        return json;
      });
      return c.body(stream, 200, {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${filename}"`,
      });
    } catch (error) {
      console.error("Global export error:", error);
      return c.json({ error: "Error al exportar" }, 500);
    }
  })

  .post("/users/create", jsonBody(createUserSchema), async (c) => {
    const { name, email, password, role } = c.req.valid("json");
    try {
      if (!password && !mailEnabled()) {
        return c.json({ error: "Sin correo configurado hay que poner una contraseña temporal" }, 400);
      }

      // Verificar que no exista (sin distinguir mayúsculas)
      const existing = await prisma.user.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
      });
      if (existing) return c.json({ error: "Ya existe un usuario con ese email" }, 409);

      const user = await prisma.user.create({
        data: {
          name,
          email,
          role,
          isActive: true,
          ...(password
            ? {
                passwordHash: await bcrypt.hash(password, 10),
                // Contraseña temporal: la DEBE cambiar en el primer login
                mustChangePassword: true,
              }
            : // Invitación: sin contraseña hasta que la cree desde el correo
              { passwordHash: null, mustChangePassword: false }),
        },
      });
      await seedDefaultCategories(user.id);

      // Si el correo falla, el usuario queda creado: se reenvía desde la lista
      const invite = password ? null : await sendInvite(user, c.var.user.name);

      return c.json(
        {
          ok: true,
          user: { id: user.id, name: user.name, email: user.email, role },
          invited: !password,
          inviteSent: invite?.ok ?? false,
        },
        201
      );
    } catch (error) {
      console.error("Create user error:", error);
      return c.json({ error: "Error al crear usuario" }, 500);
    }
  })

  .post("/users/:id/:action", async (c) => {
    const me = c.var.user;
    const { id, action } = c.req.param();
    try {
      if (id === me.id) return c.json({ error: "No puedes modificarte a ti mismo" }, 400);

      const user = await prisma.user.findUnique({ where: { id } });
      if (!user) return c.json({ error: "No encontrado" }, 404);
      if (isSystemAdmin(user)) {
        return c.json({ error: "El administrador del sistema no se puede modificar" }, 400);
      }

      switch (action) {
        case "toggle-active":
          await prisma.user.update({ where: { id }, data: { isActive: !user.isActive } });
          return c.json({ ok: true });

        case "toggle-role":
          await prisma.user.update({
            where: { id },
            data: { role: user.role === "ADMIN" ? "USER" : "ADMIN" },
          });
          return c.json({ ok: true });

        // Correos: reenviar la invitación (aún sin contraseña) o mandar un
        // enlace para restablecer la contraseña (ya activada)
        case "resend-invite":
        case "send-reset": {
          if (!mailEnabled()) return c.json(MAIL_DISABLED, 400);
          const pending = user.passwordHash === null;
          if (action === "resend-invite" && !pending) {
            return c.json({ error: "Este usuario ya activó su cuenta" }, 400);
          }
          if (action === "send-reset" && pending) {
            return c.json({ error: "Aún no activa su cuenta: reenvía la invitación" }, 400);
          }
          const result =
            action === "resend-invite"
              ? await sendInvite(user, me.name)
              : await sendPasswordResetLink(user);
          if (!result.ok) return c.json({ error: `No se pudo enviar: ${result.error}` }, 502);
          return c.json({ ok: true });
        }

        case "delete":
          await prisma.user.delete({ where: { id } });
          await deleteUserFiles(id);
          return c.json({ ok: true });

        default:
          return c.json({ error: "Acción inválida" }, 400);
      }
    } catch (error) {
      console.error("Admin user action error:", error);
      return c.json({ error: "Error en la operación" }, 500);
    }
  });

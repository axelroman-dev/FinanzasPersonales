import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@finanzas/api/lib/db";
import { toMe } from "@finanzas/api/lib/queries/me";
import { isSystemAdmin } from "@finanzas/api/lib/system-admin";
import { notifyPasswordChanged } from "@finanzas/api/lib/mail/notices";
import { CLEAR_CONFIRMATION, DELETE_CONFIRMATION } from "@finanzas/shared/danger-zone";
import { clearUserData, deleteUser, passwordMatches } from "@finanzas/api/lib/user-data";
import { dropMissingAttachments, exportUserData } from "@finanzas/api/lib/export-import";
import { backupZipStream } from "@finanzas/api/lib/backup-zip";
import { normalizeCurrencySettings } from "@finanzas/shared/currencies";
import { RATE_PROVIDERS, RATE_PROVIDER_IDS } from "@finanzas/shared/rate-providers";
import { testProvider, validateCustomUrl } from "@finanzas/api/lib/exchange-rates";
import { getCurrencyFormProps, serverBanxicoToken } from "@finanzas/api/lib/onboarding";
import type { AppEnv } from "../env";
import { requireUser } from "../middleware/session";
import { jsonBody } from "../validate";

const nameSchema = z.object({
  name: z.string().min(1).max(100),
});

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z
      .string()
      .min(8, "La contraseña debe tener al menos 8 caracteres")
      .max(100, "La contraseña debe tener como máximo 100 caracteres"),
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: "La nueva contraseña debe ser distinta a la actual",
    path: ["newPassword"],
  });

const clearSchema = z.object({
  password: z.string().min(1),
  confirmation: z.literal(CLEAR_CONFIRMATION),
});

const deleteSchema = z.object({
  password: z.string().min(1),
  confirmation: z.literal(DELETE_CONFIRMATION),
});

const currenciesSchema = z.object({
  primaryCurrency: z.string().length(3),
  secondaryCurrencies: z.array(z.string().length(3)).max(30),
  ratesProvider: z.enum(RATE_PROVIDER_IDS),
  // Solo CUSTOM
  ratesProviderUrl: z.string().trim().max(500).nullable().optional(),
  // Solo BANXICO: sin el campo se conserva el guardado; null lo borra
  banxicoToken: z.string().trim().max(200).nullable().optional(),
  // Solo MANUAL: 1 unidad de cada secundaria vale N de la principal
  manualRates: z.record(z.string(), z.number().positive()).optional(),
});

/**
 * El admin del sistema se configura con el .env: no cambia su nombre ni su
 * contraseña ni se elimina. Va antes de validar el body, como en las rutas de
 * Next (un body inválido del admin del sistema responde 403, no 400).
 */
function notForSystemAdmin(error: string) {
  return createMiddleware<AppEnv>(async (c, next) => {
    if (isSystemAdmin(c.var.user)) return c.json({ error }, 403);
    await next();
  });
}

const WRONG_PASSWORD = { error: "La contraseña es incorrecta" };

/** Quién es el usuario de la sesión */
export const me = new Hono<AppEnv>().get("/", requireUser, (c) => c.json(toMe(c.var.user)));

export const profile = new Hono<AppEnv>()
  .use(requireUser)

  .patch(
    "/",
    notForSystemAdmin("El nombre del administrador del sistema no se puede modificar"),
    jsonBody(nameSchema),
    async (c) => {
      try {
        const updated = await prisma.user.update({
          where: { id: c.var.user.id },
          data: { name: c.req.valid("json").name },
          select: { id: true, name: true, email: true, role: true },
        });
        return c.json(updated);
      } catch (error) {
        console.error("Update profile error:", error);
        return c.json({ error: "Error al actualizar perfil" }, 500);
      }
    }
  )

  .post(
    "/password",
    notForSystemAdmin("La contraseña se configura con ADMIN_PASSWORD en el .env"),
    jsonBody(passwordSchema, { error: (issues) => issues[0]?.message ?? "Datos inválidos" }),
    async (c) => {
      const user = c.var.user;
      const { currentPassword, newPassword } = c.req.valid("json");
      try {
        const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
        if (!dbUser) return c.json({ error: "Usuario no encontrado" }, 404);

        const isValid =
          !!dbUser.passwordHash && (await bcrypt.compare(currentPassword, dbUser.passwordHash));
        if (!isValid) return c.json({ error: "La contraseña actual es incorrecta" }, 400);

        await prisma.user.update({
          where: { id: user.id },
          data: {
            passwordHash: await bcrypt.hash(newPassword, 10),
            mustChangePassword: false,
            // Cierra las sesiones de otros dispositivos; esta se renueva al
            // volver a iniciar sesión (ver change-password-form)
            passwordChangedAt: new Date(),
          },
        });

        // El primer cambio de una contraseña temporal es esperado: sin aviso
        if (!dbUser.mustChangePassword) notifyPasswordChanged(dbUser, "changed");

        return c.json({ ok: true });
      } catch (error) {
        console.error("Change password error:", error);
        return c.json({ error: "Error al cambiar contraseña" }, 500);
      }
    }
  )

  /** Lo que necesita el formulario de monedas (Mi perfil y bienvenida) */
  .get("/currencies", async (c) => c.json(await getCurrencyFormProps(c.var.user)))

  .patch("/currencies", jsonBody(currenciesSchema), async (c) => {
    const user = c.var.user;
    const data = c.req.valid("json");
    try {
      const provider = RATE_PROVIDERS[data.ratesProvider];

      const inUse = await prisma.account.findMany({
        where: { userId: user.id },
        select: { currency: true },
        distinct: ["currency"],
      });
      const result = normalizeCurrencySettings({
        primary: data.primaryCurrency,
        secondary: data.secondaryCurrencies,
        previousPrimary: user.primaryCurrency,
        inUse: inUse.map((a) => a.currency),
        supported: provider.currencies,
        providerLabel: provider.label,
      });
      if (!result.ok) return c.json({ error: result.error }, 400);
      const { primaryCurrency, secondaryCurrencies } = result.settings;

      const update: Record<string, unknown> = {
        primaryCurrency,
        secondaryCurrencies,
        ratesProvider: data.ratesProvider,
        ratesProviderUrl: null,
        onboardedAt: user.onboardedAt ?? new Date(),
      };

      let url: string | null = null;
      if (data.ratesProvider === "CUSTOM") {
        url = data.ratesProviderUrl || null;
        if (!url) return c.json({ error: "Escribe la URL del proveedor" }, 400);
        const invalid = await validateCustomUrl(url);
        if (invalid) return c.json({ error: invalid }, 400);
        update.ratesProviderUrl = url;
      }

      let token: string | null = null;
      if (data.ratesProvider === "BANXICO" || data.banxicoToken !== undefined) {
        const saved = await prisma.user.findUnique({
          where: { id: user.id },
          select: { banxicoToken: true },
        });
        token =
          data.banxicoToken === undefined ? (saved?.banxicoToken ?? null) : data.banxicoToken || null;
        if (data.banxicoToken !== undefined) update.banxicoToken = token;
        if (data.ratesProvider === "BANXICO" && !token && !serverBanxicoToken()) {
          return c.json({ error: "Escribe tu token del SIE de Banxico" }, 400);
        }
      }

      if (data.ratesProvider === "MANUAL") {
        const rates: Record<string, number> = {};
        const missing: string[] = [];
        for (const code of secondaryCurrencies) {
          const rate = data.manualRates?.[code];
          if (rate) rates[code] = rate;
          else missing.push(code);
        }
        if (missing.length > 0) {
          return c.json({ error: `Escribe el tipo de cambio de ${missing.join(", ")}` }, 400);
        }
        update.manualRates = { base: primaryCurrency, rates };
        update.manualRatesAt = new Date();
      }

      // Antes de guardar, comprobar que el proveedor responde con esta configuración
      const test = await testProvider(data.ratesProvider, primaryCurrency, secondaryCurrencies, {
        url,
        token,
      });
      if (!test.ok) return c.json({ error: test.error }, 400);

      const updated = await prisma.user.update({
        where: { id: user.id },
        data: update,
        select: {
          primaryCurrency: true,
          secondaryCurrencies: true,
          ratesProvider: true,
          ratesProviderUrl: true,
          banxicoToken: true,
        },
      });
      const { banxicoToken, ...rest } = updated;
      return c.json({
        ...rest,
        hasBanxicoToken: !!banxicoToken,
        warning:
          test.missing.length > 0
            ? `${provider.label} no devolvió el tipo de cambio de ${test.missing.join(", ")}: no se incluirán en los totales`
            : null,
      });
    } catch (error) {
      console.error("Update currencies error:", error);
      return c.json({ error: "Error al guardar las monedas" }, 500);
    }
  })

  /** Respaldo del usuario: zip con los datos y los adjuntos (ver lib/backup-file.ts) */
  .get("/export", async (c) => {
    try {
      const { json, files } = await exportUserData(c.var.user.id);
      const filename = `finanzas-${new Date().toISOString().split("T")[0]}.zip`;
      const stream = backupZipStream(files, (missing) => {
        dropMissingAttachments(json.data, missing);
        return json;
      });
      return c.body(stream, 200, {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${filename}"`,
      });
    } catch (error) {
      console.error("User export error:", error);
      return c.json({ error: "Error al exportar" }, 500);
    }
  })

  .post(
    "/clear",
    jsonBody(clearSchema, { error: () => `Escribe ${CLEAR_CONFIRMATION} para confirmar` }),
    async (c) => {
      const user = c.var.user;
      try {
        if (!(await passwordMatches(user.id, c.req.valid("json").password))) {
          return c.json(WRONG_PASSWORD, 400);
        }
        await clearUserData(user.id);
        return c.json({ ok: true });
      } catch (error) {
        console.error("Clear user data error:", error);
        return c.json({ error: "Error al limpiar los datos" }, 500);
      }
    }
  )

  .post(
    "/delete",
    notForSystemAdmin("El administrador del sistema no se puede eliminar"),
    jsonBody(deleteSchema, { error: () => `Escribe ${DELETE_CONFIRMATION} para confirmar` }),
    async (c) => {
      const user = c.var.user;
      try {
        if (!(await passwordMatches(user.id, c.req.valid("json").password))) {
          return c.json(WRONG_PASSWORD, 400);
        }
        await deleteUser(user.id);
        return c.json({ ok: true });
      } catch (error) {
        console.error("Delete account error:", error);
        return c.json({ error: "Error al eliminar la cuenta" }, 500);
      }
    }
  );

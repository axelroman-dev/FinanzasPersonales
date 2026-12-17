import { Hono } from "hono";
import { z } from "zod";
import {
  applyGlobalImport,
  applyImport,
  previewGlobalImport,
  previewImport,
  type ExportData,
  type GlobalExportData,
} from "@finanzas/api/lib/export-import";
import { readBackup } from "@finanzas/shared/backup-file";
import type { AppEnv } from "../env";
import { requireUser } from "../middleware/session";

const strategySchema = z.enum(["create", "overwrite", "skip"]);

const INVALID_JSON = { error: "JSON inválido" };

type Body = {
  json: unknown;
  strategy: unknown;
  isGlobal: boolean;
  files?: Map<string, Uint8Array>;
};

/**
 * POST /api/import?mode=preview — analiza el respaldo y devuelve qué se importaría
 * POST /api/import?mode=apply — aplica el import con la estrategia elegida
 *
 * El cuerpo es JSON ({ json, strategy, isGlobal }) o un formulario con el
 * archivo de respaldo (file, strategy, isGlobal). El preview se manda como
 * JSON (el navegador extrae los datos del zip); el apply, con el archivo,
 * porque lleva los adjuntos. La sesión se revisa antes de leer el cuerpo: un
 * respaldo con adjuntos puede ser grande.
 */
export const importRoutes = new Hono<AppEnv>().post("/", requireUser, async (c) => {
  const user = c.var.user;
  try {
    const mode = c.req.query("mode");

    let body: Body;
    if (c.req.header("content-type")?.startsWith("multipart/form-data")) {
      const form = await c.req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) return c.json({ error: "Falta el archivo" }, 400);
      try {
        const backup = readBackup(new Uint8Array(await file.arrayBuffer()));
        body = {
          json: backup.json,
          files: backup.files,
          strategy: form.get("strategy") ?? undefined,
          isGlobal: form.get("isGlobal") === "true",
        };
      } catch {
        return c.json({ error: "Archivo de respaldo inválido" }, 400);
      }
    } else {
      const raw: unknown = await c.req.json().catch(() => null);
      if (!raw || typeof raw !== "object") return c.json(INVALID_JSON, 400);
      const fields = raw as Record<string, unknown>;
      body = { json: fields.json, strategy: fields.strategy, isGlobal: fields.isGlobal === true };
    }

    const { strategy, isGlobal, files } = body;
    if (!body.json || typeof body.json !== "object") return c.json(INVALID_JSON, 400);
    const json = body.json as ExportData | GlobalExportData;

    if (mode !== "preview" && mode !== "apply") return c.json({ error: "Modo inválido" }, 400);
    const parsedStrategy = strategySchema.safeParse(strategy);
    if (mode === "apply" && !parsedStrategy.success) {
      return c.json({ error: "Estrategia inválida" }, 400);
    }

    // Global (solo admin): cada usuario del backup va a su propia cuenta,
    // buscada por email. Por usuario: los datos van al usuario actual.
    if (isGlobal || json.scope === "global") {
      if (user.role !== "ADMIN") return c.json({ error: "No autorizado" }, 403);
      const globalJson = json as GlobalExportData;
      if (!Array.isArray(globalJson.users)) return c.json(INVALID_JSON, 400);
      if (mode === "preview") {
        return c.json({ ...(await previewGlobalImport(globalJson)), scope: "global" });
      }
      const result = await applyGlobalImport({
        json: globalJson,
        strategy: parsedStrategy.data!,
        files,
      });
      return c.json({ ok: true, ...result });
    }

    const userJson = json as ExportData;
    if (mode === "preview") {
      return c.json({ ...(await previewImport(user.id, userJson)), scope: "user" });
    }
    const result = await applyImport({
      userId: user.id,
      json: userJson,
      strategy: parsedStrategy.data!,
      files,
    });
    return c.json({ ok: true, ...result });
  } catch (error) {
    console.error("Import error:", error);
    return c.json({ error: "Error al importar" }, 500);
  }
});

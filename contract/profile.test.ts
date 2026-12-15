import { readBackup } from "@/lib/backup-file";
import { describe, expect, it } from "vitest";
import {
  call,
  createAccount,
  expectShape,
  expectUnauthorized,
  login,
  newSession,
  prisma,
  systemAdminSession,
} from "./helpers";

describe("GET /api/me", () => {
  it("datos del usuario de la sesión", async () => {
    const s = await newSession({ secondaryCurrencies: ["USD"] });
    const res = await s.call("/api/me");
    expect(res.status).toBe(200);
    expectShape(res);
    expect(res.body).toMatchObject({
      id: s.user.id,
      email: s.user.email,
      role: "USER",
      isSystem: false,
      mustChangePassword: false,
      primaryCurrency: "MXN",
      currencies: ["MXN", "USD"],
      onboarded: true,
    });
  });

  it("el admin del sistema", async () => {
    const admin = await systemAdminSession();
    const res = await admin.call("/api/me");
    expect(res.body).toMatchObject({ role: "ADMIN", isSystem: true });
  });
});

describe("PATCH /api/profile", () => {
  it("cambia el nombre", async () => {
    const s = await newSession();
    const res = await s.call("/api/profile", { method: "PATCH", json: { name: "Ana" } });
    expect(res.status).toBe(200);
    expectShape(res);
    expect(res.body.name).toBe("Ana");
  });

  it("400 con datos inválidos; 403 para el admin del sistema", async () => {
    const s = await newSession();
    const bad = await s.call("/api/profile", { method: "PATCH", json: { name: "" } });
    expect(bad.status).toBe(400);
    expect(bad.body).toEqual({ error: "Datos inválidos" });

    const admin = await systemAdminSession();
    const res = await admin.call("/api/profile", { method: "PATCH", json: { name: "x" } });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      error: "El nombre del administrador del sistema no se puede modificar",
    });
  });
});

describe("POST /api/profile/password", () => {
  it("cambia la contraseña y cierra las otras sesiones", async () => {
    const s = await newSession();
    const res = await s.call("/api/profile/password", {
      json: { currentPassword: s.user.password, newPassword: "nueva-contraseña" },
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expectUnauthorized(await s.call("/api/me"));
    await login(s.user.email, "nueva-contraseña");
  });

  it.each([
    [{ currentPassword: "mala", newPassword: "nueva-contraseña" }, "La contraseña actual es incorrecta"],
    [{ currentPassword: "x", newPassword: "corta" }, "La contraseña debe tener al menos 8 caracteres"],
  ])("400: %o", async (json, error) => {
    const s = await newSession();
    const res = await s.call("/api/profile/password", { json });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error });
  });

  it("400 si la nueva es igual a la actual", async () => {
    const s = await newSession();
    const res = await s.call("/api/profile/password", {
      json: { currentPassword: s.user.password, newPassword: s.user.password },
    });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "La nueva contraseña debe ser distinta a la actual" });
  });

  it("403 para el admin del sistema", async () => {
    const admin = await systemAdminSession();
    const res = await admin.call("/api/profile/password", {
      json: { currentPassword: "x", newPassword: "nueva-contraseña" },
    });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "La contraseña se configura con ADMIN_PASSWORD en el .env" });
  });
});

describe("/api/profile/currencies", () => {
  it("GET: lo que necesita el formulario de monedas", async () => {
    const s = await newSession({ secondaryCurrencies: ["USD"], manualRates: { USD: 18 } });
    const res = await s.call("/api/profile/currencies");
    expect(res.status).toBe(200);
    expectShape(res);
  });

  it("PATCH con tipos de cambio manuales", async () => {
    const s = await newSession();
    const res = await s.call("/api/profile/currencies", {
      method: "PATCH",
      json: {
        primaryCurrency: "MXN",
        secondaryCurrencies: ["USD", "EUR"],
        ratesProvider: "MANUAL",
        manualRates: { USD: 18.5, EUR: 20 },
      },
    });
    expect(res.status).toBe(200);
    expectShape(res);
    expect(res.body).toMatchObject({
      primaryCurrency: "MXN",
      secondaryCurrencies: ["USD", "EUR"],
      ratesProvider: "MANUAL",
      hasBanxicoToken: false,
      warning: null,
    });
    const me = await s.call("/api/me");
    expect(me.body.currencies).toEqual(["MXN", "USD", "EUR"]);
  });

  it.each([
    [
      "falta un tipo de cambio manual",
      { secondaryCurrencies: ["USD"], ratesProvider: "MANUAL", manualRates: {} },
      "Escribe el tipo de cambio de USD",
    ],
    ["URL vacía con proveedor propio", { ratesProvider: "CUSTOM" }, "Escribe la URL del proveedor"],
    ["Banxico sin token", { ratesProvider: "BANXICO" }, "Escribe tu token del SIE de Banxico"],
    ["proveedor desconocido", { ratesProvider: "OTRO" }, "Datos inválidos"],
  ])("400: %s", async (_name, data, error) => {
    const s = await newSession();
    const res = await s.call("/api/profile/currencies", {
      method: "PATCH",
      json: { primaryCurrency: "MXN", secondaryCurrencies: [], ...data },
    });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error });
  });
});

describe("POST /api/profile/clear", () => {
  it("borra los datos del usuario", async () => {
    const s = await newSession();
    await createAccount(s);
    const res = await s.call("/api/profile/clear", {
      json: { password: s.user.password, confirmation: "LIMPIAR" },
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(await prisma.account.count({ where: { userId: s.user.id } })).toBe(0);
  });

  it("400 sin la confirmación o con la contraseña incorrecta", async () => {
    const s = await newSession();
    const noConfirm = await s.call("/api/profile/clear", {
      json: { password: s.user.password, confirmation: "limpiar" },
    });
    expect(noConfirm.status).toBe(400);
    expect(noConfirm.body).toEqual({ error: "Escribe LIMPIAR para confirmar" });
    const wrong = await s.call("/api/profile/clear", {
      json: { password: "mala", confirmation: "LIMPIAR" },
    });
    expect(wrong.status).toBe(400);
    expect(wrong.body).toEqual({ error: "La contraseña es incorrecta" });
  });
});

describe("POST /api/profile/delete", () => {
  it("elimina la cuenta", async () => {
    const s = await newSession();
    const res = await s.call("/api/profile/delete", {
      json: { password: s.user.password, confirmation: "ELIMINAR" },
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(await prisma.user.count({ where: { id: s.user.id } })).toBe(0);
    expectUnauthorized(await s.call("/api/me"));
  });

  it("400 sin la confirmación o con la contraseña incorrecta; 403 para el admin del sistema", async () => {
    const s = await newSession();
    const noConfirm = await s.call("/api/profile/delete", {
      json: { password: s.user.password, confirmation: "x" },
    });
    expect(noConfirm.body).toEqual({ error: "Escribe ELIMINAR para confirmar" });
    const wrong = await s.call("/api/profile/delete", {
      json: { password: "mala", confirmation: "ELIMINAR" },
    });
    expect(wrong.body).toEqual({ error: "La contraseña es incorrecta" });

    const admin = await systemAdminSession();
    const res = await admin.call("/api/profile/delete", {
      json: { password: "x", confirmation: "ELIMINAR" },
    });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "El administrador del sistema no se puede eliminar" });
  });
});

describe("GET /api/profile/export y POST /api/import", () => {
  it("exporta un zip y se puede volver a importar", async () => {
    const s = await newSession();
    await createAccount(s, { name: "Exportada" });

    const zip = await s.call("/api/profile/export");
    expect(zip.status).toBe(200);
    expect(zip.headers.get("content-type")).toBe("application/zip");
    expect(zip.headers.get("content-disposition")).toMatch(
      /^attachment; filename="finanzas-\d{4}-\d{2}-\d{2}\.zip"$/
    );
    const { json } = readBackup(zip.bytes);

    const preview = await s.call("/api/import?mode=preview", { json: { json } });
    expect(preview.status).toBe(200);
    expectShape(preview, "preview");
    expect(preview.body.scope).toBe("user");

    // El otro camino: el archivo como multipart
    const form = new FormData();
    form.append("file", new Blob([zip.bytes as BlobPart]), "respaldo.zip");
    form.append("strategy", "skip");
    const apply = await s.call("/api/import?mode=apply", { method: "POST", body: form });
    expect(apply.status).toBe(200);
    expectShape(apply, "apply");
    expect(apply.body.ok).toBe(true);
  });

  it("400: modo, estrategia, JSON o archivo inválidos", async () => {
    const s = await newSession();
    const json = { version: 1, data: {} };
    expect((await s.call("/api/import?mode=otro", { json: { json } })).body).toEqual({
      error: "Modo inválido",
    });
    expect((await s.call("/api/import?mode=apply", { json: { json, strategy: "x" } })).body).toEqual({
      error: "Estrategia inválida",
    });
    expect((await s.call("/api/import?mode=preview", { json: { json: null } })).body).toEqual({
      error: "JSON inválido",
    });
    const form = new FormData();
    form.append("file", new Blob(["no es un zip"]), "x.zip");
    const res = await s.call("/api/import?mode=apply", { method: "POST", body: form });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Archivo de respaldo inválido" });
  });

  it("403 si un usuario normal importa un respaldo global", async () => {
    const s = await newSession();
    const res = await s.call("/api/import?mode=preview", {
      json: { json: { scope: "global", users: [] } },
    });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "No autorizado" });
  });

  it("401 sin sesión", async () => {
    expectUnauthorized(await call("/api/profile/export"));
    expectUnauthorized(await call("/api/import?mode=preview", { json: {} }));
  });
});

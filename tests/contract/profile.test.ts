import { describe, expect, it } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { get, patch, post } from "./helpers/http";
import {
  createAccount,
  createTransaction,
  login,
  loggedInUser,
  prisma,
  systemAdminSession,
} from "./helpers/fixtures";
import { currencyForm, me } from "./helpers/schemas";

describe("GET /api/me", () => {
  it("datos del usuario de la sesión", async () => {
    const user = await loggedInUser({ categories: false, secondaryCurrencies: ["USD"] });
    const res = await get("/api/me", { session: user.session });
    expect(res.status).toBe(200);
    expect(me.parse(res.body)).toEqual({
      id: user.id,
      name: user.name,
      email: user.email,
      role: "USER",
      isSystem: false,
      mustChangePassword: false,
      primaryCurrency: "MXN",
      currencies: ["MXN", "USD"],
      onboarded: true,
    });
  });

  it("cuenta nueva sin configuración inicial: onboarded false", async () => {
    const user = await loggedInUser({ categories: false, onboarded: false });
    const res = await get("/api/me", { session: user.session });
    expect(res.body.onboarded).toBe(false);
  });

  it("el admin del sistema: isSystem true", async () => {
    const res = await get("/api/me", { session: await systemAdminSession() });
    expect(res.body).toMatchObject({ role: "ADMIN", isSystem: true, email: "admin@finanzas.local" });
  });
});

describe("PATCH /api/profile", () => {
  it("cambia el nombre", async () => {
    const user = await loggedInUser({ categories: false });
    const res = await patch("/api/profile", { name: "Nombre nuevo" }, { session: user.session });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: user.id, name: "Nombre nuevo", email: user.email, role: "USER" });
  });

  it("nombre inválido → 400; admin del sistema → 403", async () => {
    const user = await loggedInUser({ categories: false });
    const bad = await patch("/api/profile", { name: "" }, { session: user.session });
    expect(bad.status).toBe(400);
    expect(bad.body).toEqual({ error: "Datos inválidos" });

    const admin = await patch("/api/profile", { name: "x" }, { session: await systemAdminSession() });
    expect(admin.status).toBe(403);
    expect(admin.body).toEqual({ error: "El nombre del administrador del sistema no se puede modificar" });
  });
});

describe("/api/profile/currencies", () => {
  it("GET: lo que necesita el formulario de monedas", async () => {
    const user = await loggedInUser({ categories: false, secondaryCurrencies: ["USD"], manualRates: { USD: 19 } });
    await createAccount(user.session, { currency: "USD" });
    const res = await get("/api/profile/currencies", { session: user.session });
    expect(res.status).toBe(200);
    expect(currencyForm.parse(res.body)).toMatchObject({
      initialPrimary: "MXN",
      initialSecondary: ["USD"],
      initialProvider: "MANUAL",
      hasBanxicoToken: false,
      serverBanxicoToken: false,
      inUse: ["USD"],
    });
  });

  it("PATCH con tipo de cambio manual (sin red)", async () => {
    const user = await loggedInUser({ categories: false, onboarded: false });
    const res = await patch(
      "/api/profile/currencies",
      { primaryCurrency: "MXN", secondaryCurrencies: ["USD", "EUR"], ratesProvider: "MANUAL", manualRates: { USD: 18, EUR: 20 } },
      { session: user.session }
    );
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      primaryCurrency: "MXN",
      secondaryCurrencies: ["USD", "EUR"],
      ratesProvider: "MANUAL",
      ratesProviderUrl: null,
      hasBanxicoToken: false,
      warning: null,
    });
    const after = await get("/api/me", { session: user.session });
    expect(after.body).toMatchObject({ onboarded: true, currencies: ["MXN", "USD", "EUR"] });
  });

  it("errores: falta una tasa manual, URL personalizada vacía, datos inválidos", async () => {
    const user = await loggedInUser({ categories: false });
    const missing = await patch(
      "/api/profile/currencies",
      { primaryCurrency: "MXN", secondaryCurrencies: ["USD"], ratesProvider: "MANUAL", manualRates: {} },
      { session: user.session }
    );
    expect(missing.status).toBe(400);
    expect(missing.body).toEqual({ error: "Escribe el tipo de cambio de USD" });

    const custom = await patch(
      "/api/profile/currencies",
      { primaryCurrency: "MXN", secondaryCurrencies: [], ratesProvider: "CUSTOM", ratesProviderUrl: "" },
      { session: user.session }
    );
    expect(custom.status).toBe(400);
    expect(custom.body).toEqual({ error: "Escribe la URL del proveedor" });

    const bad = await patch(
      "/api/profile/currencies",
      { primaryCurrency: "MX", secondaryCurrencies: [], ratesProvider: "MANUAL" },
      { session: user.session }
    );
    expect(bad.status).toBe(400);
    expect(bad.body).toEqual({ error: "Datos inválidos" });
  });
});

describe("POST /api/profile/password", () => {
  it("cambia la contraseña: la nueva sirve y las sesiones anteriores no", async () => {
    const user = await loggedInUser({ categories: false });
    const res = await post(
      "/api/profile/password",
      { currentPassword: user.password, newPassword: "contraseña-nueva-1" },
      { session: user.session }
    );
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });

    // Las sesiones iniciadas antes del cambio dejan de valer (authAt en ms)
    await new Promise((r) => setTimeout(r, 5));
    expect((await get("/api/me", { session: user.session })).status).toBe(401);
    await expect(login(user.email, "contraseña-nueva-1")).resolves.toBeTruthy();
  });

  it("errores: contraseña actual incorrecta, nueva igual o corta", async () => {
    const user = await loggedInUser({ categories: false });
    const wrong = await post(
      "/api/profile/password",
      { currentPassword: "incorrecta", newPassword: "contraseña-nueva-1" },
      { session: user.session }
    );
    expect(wrong.status).toBe(400);
    expect(wrong.body).toEqual({ error: "La contraseña actual es incorrecta" });

    const same = await post(
      "/api/profile/password",
      { currentPassword: user.password, newPassword: user.password },
      { session: user.session }
    );
    expect(same.status).toBe(400);
    expect(same.body).toEqual({ error: "La nueva contraseña debe ser distinta a la actual" });

    const short = await post(
      "/api/profile/password",
      { currentPassword: user.password, newPassword: "corta" },
      { session: user.session }
    );
    expect(short.status).toBe(400);
    expect(short.body).toEqual({ error: "La contraseña debe tener al menos 8 caracteres" });
  });

  it("el admin del sistema → 403", async () => {
    const res = await post(
      "/api/profile/password",
      { currentPassword: "x", newPassword: "contraseña-nueva-1" },
      { session: await systemAdminSession() }
    );
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "La contraseña se configura con ADMIN_PASSWORD en el .env" });
  });
});

describe("GET /api/profile/export", () => {
  it("un zip con datos.json", async () => {
    const user = await loggedInUser();
    const accountId = await createAccount(user.session, { name: "Exportada", balance: 10 });
    await createTransaction(user.session, { accountId, description: "Para exportar" });

    const res = await get("/api/profile/export", { session: user.session });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/zip");
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="finanzas-\d{4}-\d{2}-\d{2}\.zip"$/);

    const files = unzipSync(res.bytes);
    const data = JSON.parse(strFromU8(files["datos.json"]));
    expect(data.version).toBeDefined();
    expect(data.data.accounts.map((a: { name: string }) => a.name)).toContain("Exportada");
    expect(data.data.transactions.map((t: { description: string }) => t.description)).toContain("Para exportar");
  });
});

describe("POST /api/profile/clear", () => {
  it("borra los datos del usuario, que sigue existiendo", async () => {
    const user = await loggedInUser();
    await createAccount(user.session, { balance: 10 });

    const wrongConfirm = await post("/api/profile/clear", { password: user.password, confirmation: "SI" }, { session: user.session });
    expect(wrongConfirm.status).toBe(400);
    expect(wrongConfirm.body).toEqual({ error: "Escribe LIMPIAR para confirmar" });

    const wrongPassword = await post("/api/profile/clear", { password: "mal", confirmation: "LIMPIAR" }, { session: user.session });
    expect(wrongPassword.status).toBe(400);
    expect(wrongPassword.body).toEqual({ error: "La contraseña es incorrecta" });

    const res = await post("/api/profile/clear", { password: user.password, confirmation: "LIMPIAR" }, { session: user.session });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect((await get("/api/accounts", { session: user.session })).body).toEqual([]);
    expect((await get("/api/me", { session: user.session })).status).toBe(200);
  });
});

describe("POST /api/profile/delete", () => {
  it("elimina la cuenta del usuario", async () => {
    const user = await loggedInUser();

    const wrongConfirm = await post("/api/profile/delete", { password: user.password, confirmation: "BORRAR" }, { session: user.session });
    expect(wrongConfirm.status).toBe(400);
    expect(wrongConfirm.body).toEqual({ error: "Escribe ELIMINAR para confirmar" });

    const wrongPassword = await post("/api/profile/delete", { password: "mal", confirmation: "ELIMINAR" }, { session: user.session });
    expect(wrongPassword.status).toBe(400);
    expect(wrongPassword.body).toEqual({ error: "La contraseña es incorrecta" });

    const res = await post("/api/profile/delete", { password: user.password, confirmation: "ELIMINAR" }, { session: user.session });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(await prisma.user.findUnique({ where: { id: user.id } })).toBeNull();
    expect((await get("/api/me", { session: user.session })).status).toBe(401);
  });

  it("el admin del sistema no se puede eliminar (403)", async () => {
    const res = await post(
      "/api/profile/delete",
      { password: "x", confirmation: "ELIMINAR" },
      { session: await systemAdminSession() }
    );
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "El administrador del sistema no se puede eliminar" });
  });
});

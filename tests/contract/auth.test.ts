import { describe, expect, it, beforeAll } from "vitest";
import { bearer, del, get, patch, post } from "./helpers/http";
import { createAccount, login, loggedInUser, prisma, type LoggedIn } from "./helpers/fixtures";

/**
 * Reglas transversales de acceso: sin sesión, token inválido, contraseña por
 * cambiar, cuentas desactivadas y rutas solo para administradores.
 */

const PROTECTED_GETS = [
  "/api/me",
  "/api/accounts",
  "/api/categories",
  "/api/categories/month-totals",
  "/api/transactions",
  "/api/transactions/form-options",
  "/api/subscriptions",
  "/api/wishlist",
  "/api/dashboard",
  "/api/reports?from=2026-01-01&to=2026-01-31",
  "/api/rates",
  "/api/profile/currencies",
  "/api/profile/export",
  "/api/admin/stats",
  "/api/admin/users",
  "/api/admin/settings",
  "/api/admin/update",
  "/api/admin/export",
];

const PROTECTED_MUTATIONS: [string, string][] = [
  ["POST", "/api/accounts"],
  ["PATCH", "/api/accounts/x"],
  ["DELETE", "/api/accounts/x"],
  ["POST", "/api/categories"],
  ["PATCH", "/api/categories/x"],
  ["DELETE", "/api/categories/x"],
  ["POST", "/api/transactions"],
  ["PATCH", "/api/transactions/x"],
  ["DELETE", "/api/transactions/x"],
  ["POST", "/api/transactions/x/attachments"],
  ["DELETE", "/api/attachments/x"],
  ["POST", "/api/subscriptions"],
  ["PATCH", "/api/subscriptions/x"],
  ["DELETE", "/api/subscriptions/x"],
  ["POST", "/api/wishlist"],
  ["PATCH", "/api/wishlist/x"],
  ["DELETE", "/api/wishlist/x"],
  ["PATCH", "/api/profile"],
  ["PATCH", "/api/profile/currencies"],
  ["POST", "/api/profile/password"],
  ["POST", "/api/profile/clear"],
  ["POST", "/api/profile/delete"],
  ["POST", "/api/import?mode=preview"],
  ["POST", "/api/admin/settings/registration"],
  ["POST", "/api/admin/users/create"],
  ["POST", "/api/admin/users/x/toggle-active"],
  ["POST", "/api/admin/mail-test"],
];

const send = (method: string, path: string, opts = {}) =>
  method === "POST"
    ? post(path, {}, opts)
    : method === "PATCH"
      ? patch(path, {}, opts)
      : del(path, opts);

describe("sin sesión", () => {
  it.each(PROTECTED_GETS)("GET %s → 401", async (path) => {
    const res = await get(path);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Unauthorized" });
  });

  it.each(PROTECTED_MUTATIONS)("%s %s → 401", async (method, path) => {
    const res = await send(method, path);
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Unauthorized" });
  });

  it("un token Bearer inválido → 401, aunque la ruta exista", async () => {
    const res = await get("/api/me", { session: bearer("no-es-un-jwt") });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Unauthorized" });
  });
});

describe("contraseña por cambiar (mustChangePassword)", () => {
  let user: LoggedIn;
  beforeAll(async () => {
    user = await loggedInUser({ mustChangePassword: true });
  });

  it.each(["/api/accounts", "/api/dashboard", "/api/transactions", "/api/admin/stats"])(
    "GET %s → 403 MUST_CHANGE_PASSWORD",
    async (path) => {
      const res = await get(path, { session: user.session });
      expect(res.status).toBe(403);
      expect(res.body).toEqual({
        error: "Debes cambiar tu contraseña",
        code: "MUST_CHANGE_PASSWORD",
      });
    }
  );

  it("las mutaciones también → 403 MUST_CHANGE_PASSWORD", async () => {
    const res = await post("/api/accounts", { name: "x", type: "DEBIT", balance: 0 }, { session: user.session });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("MUST_CHANGE_PASSWORD");
  });

  it("GET /api/me sí responde, con mustChangePassword: true", async () => {
    const res = await get("/api/me", { session: user.session });
    expect(res.status).toBe(200);
    expect(res.body.mustChangePassword).toBe(true);
  });

  it("/api/profile y sus subrutas siguen permitidas", async () => {
    const currencies = await get("/api/profile/currencies", { session: user.session });
    expect(currencies.status).toBe(200);
    const profile = await patch("/api/profile", { name: "Nuevo nombre" }, { session: user.session });
    expect(profile.status).toBe(200);
  });

  it("POST /api/profile/password cambia la contraseña y quita la marca", async () => {
    const res = await post(
      "/api/profile/password",
      { currentPassword: user.password, newPassword: "otra-contraseña-1" },
      { session: user.session }
    );
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    const db = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(db.mustChangePassword).toBe(false);

    // Con una sesión nueva ya no hay restricción
    const fresh = bearer((await login(user.email, "otra-contraseña-1")).accessToken);
    expect((await get("/api/accounts", { session: fresh })).status).toBe(200);
  });
});

describe("sesiones que dejan de valer", () => {
  it("usuario desactivado: su token ya no sirve (401)", async () => {
    const user = await loggedInUser();
    await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });
    const res = await get("/api/me", { session: user.session });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Unauthorized" });
  });

  it("usuario eliminado: su token ya no sirve (401)", async () => {
    const user = await loggedInUser({ categories: false });
    await prisma.user.delete({ where: { id: user.id } });
    const res = await get("/api/accounts", { session: user.session });
    expect(res.status).toBe(401);
  });

  it("contraseña cambiada después de iniciar sesión: 401", async () => {
    const user = await loggedInUser();
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordChangedAt: new Date(Date.now() + 1000) },
    });
    const res = await get("/api/me", { session: user.session });
    expect(res.status).toBe(401);
  });
});

describe("rutas de administración", () => {
  let user: LoggedIn;
  beforeAll(async () => {
    user = await loggedInUser();
  });

  it.each(["/api/admin/stats", "/api/admin/users", "/api/admin/settings", "/api/admin/update"])(
    "GET %s de un usuario normal → 403",
    async (path) => {
      const res = await get(path, { session: user.session });
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ error: "Forbidden" });
    }
  );

  // Antes de Hono respondían 500 (o 307 en mail-test): el try/catch atrapaba
  // la redirección de requireAdmin(). Ahora todas → 403 y no se aplica nada.
  it("un usuario normal no puede cambiar la configuración de registro", async () => {
    const res = await post("/api/admin/settings/registration", { allow: true }, { session: user.session });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "Forbidden" });
    const config = await prisma.appConfig.findUnique({ where: { id: "singleton" } });
    expect(config?.allowRegistration).toBe(false);
  });

  it("un usuario normal no puede crear usuarios", async () => {
    const email = `nope-${Date.now()}@contract.test`;
    const res = await post(
      "/api/admin/users/create",
      { name: "x", email, password: "12345678" },
      { session: user.session }
    );
    expect(res.status).toBe(403);
    expect(await prisma.user.findUnique({ where: { email } })).toBeNull();
  });

  it("un usuario normal no puede modificar a otro", async () => {
    const other = await loggedInUser({ categories: false });
    const res = await post(`/api/admin/users/${other.id}/toggle-active`, undefined, { session: user.session });
    expect(res.status).toBe(403);
    const db = await prisma.user.findUniqueOrThrow({ where: { id: other.id } });
    expect(db.isActive).toBe(true);
  });

  it("un usuario normal no puede exportar todo", async () => {
    const res = await get("/api/admin/export", { session: user.session });
    expect(res.status).toBe(403);
    expect(res.headers.get("content-type")).not.toBe("application/zip");
  });

  it("un usuario normal no puede mandar el correo de prueba", async () => {
    const res = await post("/api/admin/mail-test", { to: "x@contract.test" }, { session: user.session });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "Forbidden" });
  });
});

describe("aislamiento entre usuarios", () => {
  it("no se ve ni se toca lo de otro usuario", async () => {
    const owner = await loggedInUser();
    const intruder = await loggedInUser();
    const accountId = await createAccount(owner.session, { name: "Privada", balance: 50 });

    const list = await get("/api/accounts", { session: intruder.session });
    expect(list.body.map((a: { id: string }) => a.id)).not.toContain(accountId);

    const edit = await patch(`/api/accounts/${accountId}`, { name: "Hackeada" }, { session: intruder.session });
    expect(edit.status).toBe(404);
    const remove = await del(`/api/accounts/${accountId}`, { session: intruder.session });
    expect(remove.status).toBe(404);

    const db = await prisma.account.findUniqueOrThrow({ where: { id: accountId } });
    expect(db.name).toBe("Privada");
  });
});

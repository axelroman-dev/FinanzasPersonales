import { beforeAll, describe, expect, it } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { get, post } from "./helpers/http";
import { createUser, loggedInUser, prisma, systemAdminSession, uniqueEmail, type LoggedIn } from "./helpers/fixtures";
import type { Session } from "./helpers/http";
import { adminSettings, adminStats, adminUsers, importPreview } from "./helpers/schemas";

/** El servidor de prueba no tiene correo: las invitaciones no aplican */

let admin: LoggedIn;
let system: Session;
beforeAll(async () => {
  admin = await loggedInUser({ role: "ADMIN", categories: false });
  system = await systemAdminSession();
});

describe("GET /api/admin/*", () => {
  it("stats: conteos globales", async () => {
    const res = await get("/api/admin/stats", { session: admin.session });
    expect(res.status).toBe(200);
    const stats = adminStats.parse(res.body);
    expect(stats.users).toBeGreaterThanOrEqual(2);
    expect(stats.activeUsers).toBeLessThanOrEqual(stats.users);
    expect(stats.invitedUsers).toBeLessThanOrEqual(stats.users);
    expect(stats.attachments.bytes).toBeGreaterThanOrEqual(0);
  });

  it("users: todos, los más nuevos primero, con quién es quién", async () => {
    const invited = await createUser({ withPassword: false, categories: false });
    const res = await get("/api/admin/users", { session: admin.session });
    expect(res.status).toBe(200);
    const body = adminUsers.parse(res.body);
    expect(body.canEmail).toBe(false);
    expect(body.users[0].id).toBe(invited.id);
    expect(body.users[0]).toMatchObject({ invitePending: true, isSystem: false, isSelf: false });
    expect(body.users.find((u) => u.id === admin.id)).toMatchObject({ isSelf: true, role: "ADMIN" });
    // Con sesión, el último acceso; el invitado nunca ha entrado
    expect(body.users.find((u) => u.id === admin.id)?.lastAccessAt).not.toBeNull();
    expect(body.users.find((u) => u.id === invited.id)).toMatchObject({ lastAccessAt: null });
    expect(body.users.find((u) => u.email === "admin@finanzas.local")).toMatchObject({ isSystem: true });
  });

  it("settings: registro, correo y destinatario de prueba", async () => {
    const res = await get("/api/admin/settings", { session: admin.session });
    expect(res.status).toBe(200);
    expect(adminSettings.parse(res.body)).toMatchObject({ mail: null, mailTestDefaultTo: admin.email });

    const sys = await get("/api/admin/settings", { session: system });
    expect(sys.body.mailTestDefaultTo).toBe("");
  });

  it("update: null con UPDATE_CHECK=false", async () => {
    const res = await get("/api/admin/update", { session: admin.session });
    expect(res.status).toBe(200);
    expect(res.body).toBeNull();
  });

  it("export: un zip con todos los usuarios", async () => {
    const res = await get("/api/admin/export", { session: admin.session });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/zip");
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="finanzas-global-\d{4}-\d{2}-\d{2}\.zip"$/);
    const data = JSON.parse(strFromU8(unzipSync(res.bytes)["datos.json"]));
    expect(data.scope).toBe("global");
    expect(Array.isArray(data.users)).toBe(true);

    // El mismo respaldo se puede previsualizar como import global
    const preview = await post("/api/import?mode=preview", { json: data, isGlobal: true }, { session: admin.session });
    expect(preview.status).toBe(200);
    expect(importPreview.parse(preview.body)).toMatchObject({ scope: "global", errors: [] });
  });
});

describe("POST /api/admin/settings/registration", () => {
  it("abre y cierra el registro", async () => {
    const open = await post("/api/admin/settings/registration", { allow: true }, { session: admin.session });
    expect(open.status).toBe(200);
    expect(open.body).toEqual({ ok: true });
    expect((await get("/api/public/config")).body.allowRegistration).toBe(true);

    const settings = await get("/api/admin/settings", { session: admin.session });
    expect(settings.body.updated).toMatchObject({ byName: admin.name });

    await post("/api/admin/settings/registration", { allow: false }, { session: admin.session });
    expect((await get("/api/public/config")).body.allowRegistration).toBe(false);
  });

  it("datos inválidos → 400", async () => {
    const res = await post("/api/admin/settings/registration", { allow: "sí" }, { session: admin.session });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Datos inválidos" });
  });
});

describe("POST /api/admin/users/create", () => {
  it("con contraseña temporal: debe cambiarla al entrar", async () => {
    const email = uniqueEmail("nuevo");
    const res = await post(
      "/api/admin/users/create",
      { name: "Nuevo", email, password: "temporal-123" },
      { session: admin.session }
    );
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      ok: true,
      user: { id: expect.any(String), name: "Nuevo", email, role: "USER" },
      invited: false,
      inviteSent: false,
    });
    const db = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(db.mustChangePassword).toBe(true);
    expect(await prisma.category.count({ where: { userId: db.id } })).toBeGreaterThan(0);
  });

  it("errores: sin contraseña ni correo, correo repetido, datos inválidos", async () => {
    const noMail = await post("/api/admin/users/create", { name: "x", email: uniqueEmail() }, { session: admin.session });
    expect(noMail.status).toBe(400);
    expect(noMail.body).toEqual({ error: "Sin correo configurado hay que poner una contraseña temporal" });

    const dup = await post(
      "/api/admin/users/create",
      { name: "x", email: admin.email.toUpperCase(), password: "temporal-123" },
      { session: admin.session }
    );
    expect(dup.status).toBe(409);
    expect(dup.body).toEqual({ error: "Ya existe un usuario con ese email" });

    const bad = await post("/api/admin/users/create", { name: "", email: "x" }, { session: admin.session });
    expect(bad.status).toBe(400);
    expect(bad.body).toEqual({ error: "Datos inválidos" });
  });
});

describe("POST /api/admin/users/:id/:action", () => {
  it("toggle-active y toggle-role", async () => {
    const user = await createUser({ categories: false });
    const active = await post(`/api/admin/users/${user.id}/toggle-active`, undefined, { session: admin.session });
    expect(active.status).toBe(200);
    expect(active.body).toEqual({ ok: true });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).isActive).toBe(false);

    const role = await post(`/api/admin/users/${user.id}/toggle-role`, undefined, { session: admin.session });
    expect(role.status).toBe(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).role).toBe("ADMIN");
  });

  it("delete", async () => {
    const user = await createUser({ categories: false });
    const res = await post(`/api/admin/users/${user.id}/delete`, undefined, { session: admin.session });
    expect(res.status).toBe(200);
    expect(await prisma.user.findUnique({ where: { id: user.id } })).toBeNull();
  });

  it("errores: a sí mismo, al admin del sistema, inexistente, acción inválida, sin correo", async () => {
    const self = await post(`/api/admin/users/${admin.id}/toggle-active`, undefined, { session: admin.session });
    expect(self.status).toBe(400);
    expect(self.body).toEqual({ error: "No puedes modificarte a ti mismo" });

    const sys = await prisma.user.findUniqueOrThrow({ where: { email: "admin@finanzas.local" } });
    const system = await post(`/api/admin/users/${sys.id}/toggle-role`, undefined, { session: admin.session });
    expect(system.status).toBe(400);
    expect(system.body).toEqual({ error: "El administrador del sistema no se puede modificar" });

    const missing = await post("/api/admin/users/no-existe/delete", undefined, { session: admin.session });
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ error: "No encontrado" });

    const user = await createUser({ categories: false });
    const invalid = await post(`/api/admin/users/${user.id}/otra-cosa`, undefined, { session: admin.session });
    expect(invalid.status).toBe(400);
    expect(invalid.body).toEqual({ error: "Acción inválida" });

    for (const action of ["resend-invite", "send-reset"]) {
      const res = await post(`/api/admin/users/${user.id}/${action}`, undefined, { session: admin.session });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "El correo no está configurado" });
    }
  });
});

describe("POST /api/admin/mail-test", () => {
  it("sin correo configurado → 400", async () => {
    const res = await post("/api/admin/mail-test", { to: "x@contract.test" }, { session: admin.session });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "El correo no está configurado" });
  });
});

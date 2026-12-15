import { readBackup } from "@/lib/backup-file";
import { beforeAll, describe, expect, it } from "vitest";
import {
  createUser,
  expectShape,
  newSession,
  prisma,
  session,
  systemAdminSession,
  type ApiResponse,
  type Session,
} from "./helpers";

let admin: Session;
let user: Session;

beforeAll(async () => {
  admin = await systemAdminSession();
  user = await newSession();
});

/**
 * Un usuario normal no pasa. Hoy las rutas con requireAdmin() responden 500
 * (la redirección que lanza la atrapa su try/catch) o 307 a "/"; las de
 * withAdmin, 403. Al migrar a Hono deberían quedar todas en 403: por eso aquí
 * solo se exige que no sea un 2xx.
 */
function expectRejected(res: ApiResponse) {
  expect(res.status).toBeGreaterThanOrEqual(300);
}

describe("lecturas de admin", () => {
  it.each(["/api/admin/stats", "/api/admin/users", "/api/admin/settings"])("GET %s", async (path) => {
    const res = await admin.call(path);
    expect(res.status).toBe(200);
    expectShape(res);
  });

  it("GET /api/admin/update: null con UPDATE_CHECK=false", async () => {
    const res = await admin.call("/api/admin/update");
    expect(res.status).toBe(200);
    expect(res.body).toBeNull();
  });

  it.each(["/api/admin/stats", "/api/admin/users", "/api/admin/settings", "/api/admin/update"])(
    "403 para un usuario normal: GET %s",
    async (path) => {
      const res = await user.call(path);
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ error: "Forbidden" });
    }
  );
});

describe("POST /api/admin/users/create", () => {
  it("con contraseña temporal: debe cambiarla al entrar", async () => {
    const email = `nuevo-${Date.now()}@contract.test`;
    const res = await admin.call("/api/admin/users/create", {
      json: { name: "Nuevo", email, password: "temporal-123" },
    });
    expect(res.status).toBe(201);
    expectShape(res);
    expect(res.body).toMatchObject({ ok: true, invited: false, inviteSent: false });
    const s = await session({ id: res.body.user.id, email, name: "Nuevo", password: "temporal-123" });
    expect((await s.call("/api/me")).body.mustChangePassword).toBe(true);
    expect(await prisma.category.count({ where: { userId: res.body.user.id } })).toBeGreaterThan(0);
  });

  it("400 sin contraseña y sin correo configurado", async () => {
    const res = await admin.call("/api/admin/users/create", {
      json: { name: "Invitado", email: `inv-${Date.now()}@contract.test` },
    });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Sin correo configurado hay que poner una contraseña temporal" });
  });

  it("409 con un correo que ya existe (sin importar mayúsculas)", async () => {
    const res = await admin.call("/api/admin/users/create", {
      json: { name: "x", email: user.user.email.toUpperCase(), password: "temporal-123" },
    });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Ya existe un usuario con ese email" });
  });

  it("400 con datos inválidos", async () => {
    const res = await admin.call("/api/admin/users/create", { json: { name: "", email: "x" } });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Datos inválidos" });
  });

  it("un usuario normal no puede", async () => {
    const res = await user.call("/api/admin/users/create", {
      json: { name: "x", email: `x-${Date.now()}@contract.test`, password: "temporal-123" },
    });
    expectRejected(res);
  });
});

describe("POST /api/admin/users/:id/:action", () => {
  it("toggle-active y toggle-role", async () => {
    const target = await createUser();
    const active = await admin.call(`/api/admin/users/${target.id}/toggle-active`, { method: "POST" });
    expect(active.status).toBe(200);
    expect(active.body).toEqual({ ok: true });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: target.id } })).isActive).toBe(false);

    const role = await admin.call(`/api/admin/users/${target.id}/toggle-role`, { method: "POST" });
    expect(role.status).toBe(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: target.id } })).role).toBe("ADMIN");
  });

  it("delete", async () => {
    const target = await createUser();
    const res = await admin.call(`/api/admin/users/${target.id}/delete`, { method: "POST" });
    expect(res.status).toBe(200);
    expect(await prisma.user.count({ where: { id: target.id } })).toBe(0);
  });

  it("400 sin correo para reenviar la invitación o mandar el enlace", async () => {
    const target = await createUser({ password: null });
    for (const action of ["resend-invite", "send-reset"]) {
      const res = await admin.call(`/api/admin/users/${target.id}/${action}`, { method: "POST" });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "El correo no está configurado" });
    }
  });

  it("400 con una acción inválida, sobre sí mismo o sobre el admin del sistema; 404 si no existe", async () => {
    const target = await createUser();
    const invalid = await admin.call(`/api/admin/users/${target.id}/otra`, { method: "POST" });
    expect(invalid.status).toBe(400);
    expect(invalid.body).toEqual({ error: "Acción inválida" });

    const self = await admin.call(`/api/admin/users/${admin.user.id}/toggle-role`, { method: "POST" });
    expect(self.status).toBe(400);
    expect(self.body).toEqual({ error: "No puedes modificarte a ti mismo" });

    const otherAdmin = await newSession({ role: "ADMIN" });
    const system = await otherAdmin.call(`/api/admin/users/${admin.user.id}/toggle-active`, {
      method: "POST",
    });
    expect(system.status).toBe(400);
    expect(system.body).toEqual({ error: "El administrador del sistema no se puede modificar" });

    const missing = await admin.call("/api/admin/users/no-existe/delete", { method: "POST" });
    expect(missing.status).toBe(404);
  });

  it("un usuario normal no puede", async () => {
    const target = await createUser();
    expectRejected(await user.call(`/api/admin/users/${target.id}/delete`, { method: "POST" }));
    expect(await prisma.user.count({ where: { id: target.id } })).toBe(1);
  });
});

describe("POST /api/admin/settings/registration", () => {
  it("abre y cierra el registro", async () => {
    const open = await admin.call("/api/admin/settings/registration", { json: { allow: true } });
    expect(open.status).toBe(200);
    expect(open.body).toEqual({ ok: true });
    expect((await admin.call("/api/public/config")).body.allowRegistration).toBe(true);

    await admin.call("/api/admin/settings/registration", { json: { allow: false } });
    expect((await admin.call("/api/public/config")).body.allowRegistration).toBe(false);
  });

  it("400 con datos inválidos; un usuario normal no puede", async () => {
    const bad = await admin.call("/api/admin/settings/registration", { json: { allow: "sí" } });
    expect(bad.status).toBe(400);
    expectRejected(await user.call("/api/admin/settings/registration", { json: { allow: true } }));
  });
});

describe("POST /api/admin/mail-test", () => {
  it("400 sin correo configurado; un usuario normal no puede", async () => {
    const res = await admin.call("/api/admin/mail-test", { json: { to: "a@b.test" } });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "El correo no está configurado" });
    expectRejected(await user.call("/api/admin/mail-test", { json: { to: "a@b.test" } }));
  });
});

describe("GET /api/admin/export", () => {
  it("zip con los datos de todos; se puede previsualizar como import global", async () => {
    const res = await admin.call("/api/admin/export");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/zip");
    expect(res.headers.get("content-disposition")).toMatch(
      /^attachment; filename="finanzas-global-\d{4}-\d{2}-\d{2}\.zip"$/
    );
    const { json } = readBackup(res.bytes);
    const preview = await admin.call("/api/import?mode=preview", { json: { json, isGlobal: true } });
    expect(preview.status).toBe(200);
    expect(preview.body.scope).toBe("global");
    expectShape(preview);
  });

  it("un usuario normal no puede", async () => {
    expectRejected(await user.call("/api/admin/export"));
  });
});

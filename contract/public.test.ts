import { issueAuthToken } from "@/lib/auth-tokens";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { call, createUser, expectShape, login, prisma, systemAdminSession } from "./helpers";

async function setRegistration(allow: boolean) {
  const admin = await systemAdminSession();
  const res = await admin.call("/api/admin/settings/registration", { json: { allow } });
  expect(res.status).toBe(200);
}

describe("GET /api/public/config", () => {
  it("opciones de las páginas sin sesión", async () => {
    const res = await call("/api/public/config");
    expect(res.status).toBe(200);
    expectShape(res);
    // Sin correo configurado
    expect(res.body.canResetPassword).toBe(false);
  });
});

describe("registro", () => {
  it("403 con el registro cerrado", async () => {
    await setRegistration(false);
    const res = await call("/api/register", {
      json: { name: "x", email: "x@contract.test", password: "contraseña-1" },
    });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "Registro deshabilitado" });
    for (const path of ["/api/register/verify", "/api/register/resend"]) {
      const r = await call(path, { json: { email: "x@contract.test", code: "123456" } });
      expect(r.status).toBe(403);
    }
  });

  describe("con el registro abierto y sin correo", () => {
    beforeAll(() => setRegistration(true));
    afterAll(() => setRegistration(false));

    it("crea la cuenta directo, con sus categorías", async () => {
      const email = `reg-${Date.now()}@contract.test`;
      const res = await call("/api/register", {
        json: { name: "Registrada", email, password: "contraseña-1" },
      });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true });
      await login(email, "contraseña-1");
      const user = await prisma.user.findUniqueOrThrow({ where: { email } });
      expect(await prisma.category.count({ where: { userId: user.id } })).toBeGreaterThan(0);
    });

    it("409 con un correo que ya existe", async () => {
      const user = await createUser();
      const res = await call("/api/register", {
        json: { name: "x", email: user.email, password: "contraseña-1" },
      });
      expect(res.status).toBe(409);
      expect(res.body).toEqual({ error: "Ya existe una cuenta con ese email" });
    });

    it("400 con datos inválidos", async () => {
      const res = await call("/api/register", { json: { name: "x", email: "x", password: "corta" } });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "Datos inválidos" });
    });

    it("429 tras 10 intentos desde la misma IP", async () => {
      const headers = { "X-Forwarded-For": "10.201.0.1" };
      for (let i = 0; i < 10; i++) {
        await call("/api/register", { headers, json: {} });
      }
      const res = await call("/api/register", { headers, json: {} });
      expect(res.status).toBe(429);
      expect(res.body).toEqual({ error: "Demasiados intentos. Intenta de nuevo más tarde." });
    });
  });
});

describe("recuperar la contraseña", () => {
  it("POST /api/password/forgot: 503 sin correo configurado", async () => {
    const res = await call("/api/password/forgot", { json: { email: "x@contract.test" } });
    expect(res.status).toBe(503);
    expect(res.body).toEqual({
      error: "La recuperación por correo no está disponible. Pide ayuda a un administrador.",
    });
  });

  it("con un enlace válido: GET da el correo y POST pone la contraseña nueva una sola vez", async () => {
    const user = await createUser();
    const token = await issueAuthToken(user.id, "PASSWORD_RESET");

    const info = await call(`/api/password/reset?token=${token}`);
    expect(info.status).toBe(200);
    expect(info.body).toEqual({ email: user.email });

    const res = await call("/api/password/reset", { json: { token, password: "restablecida-1" } });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    await login(user.email, "restablecida-1");

    const again = await call("/api/password/reset", { json: { token, password: "otra-vez-123" } });
    expect(again.status).toBe(400);
    expect(again.body).toEqual({ error: "El enlace no es válido o ya venció. Pide uno nuevo." });
  });

  it("404 con un enlace inválido; 400 con una contraseña corta", async () => {
    const info = await call("/api/password/reset?token=inventado");
    expect(info.status).toBe(404);
    expect(info.body).toEqual({ error: "Enlace no válido" });
    const short = await call("/api/password/reset", { json: { token: "x", password: "corta" } });
    expect(short.status).toBe(400);
    expect(short.body).toEqual({ error: "La contraseña debe tener al menos 8 caracteres" });
  });
});

describe("aceptar una invitación", () => {
  it("GET da los datos y POST activa la cuenta", async () => {
    const user = await createUser({ password: null });
    const token = await issueAuthToken(user.id, "INVITE");

    const info = await call(`/api/invite/accept?token=${token}`);
    expect(info.status).toBe(200);
    expect(info.body).toEqual({ name: user.name, email: user.email });

    const res = await call("/api/invite/accept", { json: { token, password: "mi-contraseña" } });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, email: user.email });
    await login(user.email, "mi-contraseña");

    const again = await call("/api/invite/accept", { json: { token, password: "mi-contraseña" } });
    expect(again.status).toBe(400);
  });

  it("404 con una invitación inválida o de un usuario desactivado", async () => {
    expect((await call("/api/invite/accept?token=inventado")).status).toBe(404);
    const inactive = await createUser({ password: null, isActive: false });
    const token = await issueAuthToken(inactive.id, "INVITE");
    const res = await call(`/api/invite/accept?token=${token}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Invitación no válida" });
  });
});

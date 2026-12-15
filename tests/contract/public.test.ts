import { afterAll, describe, expect, it } from "vitest";
import { get, post, randomIp } from "./helpers/http";
import { createUser, issueLinkToken, login, prisma, systemAdminSession, uniqueEmail } from "./helpers/fixtures";
import { publicConfig } from "./helpers/schemas";

/**
 * Rutas sin sesión: configuración pública, registro, recuperar contraseña e
 * invitaciones. El servidor de prueba no tiene correo, así que los enlaces se
 * crean directo en la base de datos, como los mandaría el correo.
 */

// Por la API de admin: el servidor guarda la configuración en caché
async function setRegistration(allow: boolean) {
  const res = await post("/api/admin/settings/registration", { allow }, { session: await systemAdminSession() });
  if (res.status !== 200) throw new Error(`No se pudo cambiar el registro: ${res.status}`);
}

afterAll(() => setRegistration(false));

describe("GET /api/public/config", () => {
  it("responde sin sesión", async () => {
    await setRegistration(false);
    const res = await get("/api/public/config");
    expect(res.status).toBe(200);
    expect(publicConfig.parse(res.body)).toEqual({ allowRegistration: false, canResetPassword: false });
  });
});

describe("POST /api/register", () => {
  it("con el registro cerrado → 403", async () => {
    await setRegistration(false);
    const res = await post("/api/register", { name: "x", email: uniqueEmail(), password: "contraseña-1" });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "Registro deshabilitado" });
  });

  it("sin correo configurado crea la cuenta directo, con categorías", async () => {
    await setRegistration(true);
    const email = uniqueEmail("registro");
    const res = await post("/api/register", { name: "Registrada", email, password: "contraseña-1" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });

    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(user).toMatchObject({ role: "USER", isActive: true, onboardedAt: null });
    expect(await prisma.category.count({ where: { userId: user.id } })).toBeGreaterThan(0);
    await expect(login(email, "contraseña-1")).resolves.toBeTruthy();

    const dup = await post("/api/register", { name: "Otra", email, password: "contraseña-1" });
    expect(dup.status).toBe(409);
    expect(dup.body).toEqual({ error: "Ya existe una cuenta con ese email" });
  });

  it("datos inválidos → 400", async () => {
    await setRegistration(true);
    for (const body of [{}, { name: "x", email: "no", password: "contraseña-1" }, { name: "x", email: uniqueEmail(), password: "corta" }]) {
      const res = await post("/api/register", body);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "Datos inválidos" });
    }
  });

  it("más de 10 intentos por hora desde la misma IP → 429", async () => {
    await setRegistration(false);
    const opts = { headers: { "X-Forwarded-For": randomIp() } };
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      statuses.push((await post("/api/register", {}, opts)).status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 403)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});

describe("POST /api/register/verify y /resend", () => {
  it("registro cerrado → 403", async () => {
    await setRegistration(false);
    expect((await post("/api/register/verify", { email: uniqueEmail(), code: "123456" })).status).toBe(403);
    expect((await post("/api/register/resend", { email: uniqueEmail() })).status).toBe(403);
  });

  it("sin registro pendiente → 404; datos inválidos → 400", async () => {
    await setRegistration(true);
    const verify = await post("/api/register/verify", { email: uniqueEmail(), code: "123456" });
    expect(verify.status).toBe(404);
    expect(verify.body).toEqual({ error: "Ese código ya no es válido. Regístrate de nuevo." });

    const badCode = await post("/api/register/verify", { email: uniqueEmail(), code: "12" });
    expect(badCode.status).toBe(400);
    expect(badCode.body).toEqual({ error: "El código tiene 6 dígitos" });

    const resend = await post("/api/register/resend", { email: uniqueEmail() });
    expect(resend.status).toBe(404);
    expect(resend.body).toEqual({ error: "No hay un registro pendiente con ese correo" });

    const badEmail = await post("/api/register/resend", { email: "no" });
    expect(badEmail.status).toBe(400);
    expect(badEmail.body).toEqual({ error: "Datos inválidos" });
  });
});

describe("POST /api/password/forgot", () => {
  it("sin correo configurado → 503", async () => {
    const res = await post("/api/password/forgot", { email: uniqueEmail() });
    expect(res.status).toBe(503);
    expect(res.body.error).toBeTypeOf("string");
  });
});

describe("/api/password/reset", () => {
  it("GET con un enlace válido devuelve el correo; inválido → 404", async () => {
    const user = await createUser({ categories: false });
    const token = await issueLinkToken(user.id, "PASSWORD_RESET");
    const res = await get(`/api/password/reset?token=${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ email: user.email });

    const bad = await get("/api/password/reset?token=no-existe");
    expect(bad.status).toBe(404);
    expect(bad.body).toEqual({ error: "Enlace no válido" });
    expect((await get("/api/password/reset")).status).toBe(404);
  });

  it("POST pone la contraseña nueva; el enlace es de un solo uso", async () => {
    const user = await createUser({ categories: false, mustChangePassword: true });
    const token = await issueLinkToken(user.id, "PASSWORD_RESET");
    const res = await post("/api/password/reset", { token, password: "restablecida-1" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    await expect(login(user.email, "restablecida-1")).resolves.toBeTruthy();
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).mustChangePassword).toBe(false);

    const again = await post("/api/password/reset", { token, password: "otra-vez-123" });
    expect(again.status).toBe(400);
    expect(again.body).toEqual({ error: "El enlace no es válido o ya venció. Pide uno nuevo." });
  });

  it("un enlace vencido no sirve; contraseña corta → 400", async () => {
    const user = await createUser({ categories: false });
    const expired = await issueLinkToken(user.id, "PASSWORD_RESET", -1000);
    expect((await get(`/api/password/reset?token=${expired}`)).status).toBe(404);
    expect((await post("/api/password/reset", { token: expired, password: "restablecida-1" })).status).toBe(400);

    const short = await post("/api/password/reset", { token: "x", password: "corta" });
    expect(short.status).toBe(400);
    expect(short.body).toEqual({ error: "La contraseña debe tener al menos 8 caracteres" });
  });

  it("un enlace de invitación no sirve para restablecer", async () => {
    const user = await createUser({ categories: false });
    const invite = await issueLinkToken(user.id, "INVITE");
    expect((await get(`/api/password/reset?token=${invite}`)).status).toBe(404);
  });
});

describe("/api/invite/accept", () => {
  it("GET con invitación válida devuelve nombre y correo; inválida → 404", async () => {
    const user = await createUser({ categories: false, withPassword: false });
    const token = await issueLinkToken(user.id, "INVITE");
    const res = await get(`/api/invite/accept?token=${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ name: user.name, email: user.email });

    const bad = await get("/api/invite/accept?token=no-existe");
    expect(bad.status).toBe(404);
    expect(bad.body).toEqual({ error: "Invitación no válida" });
  });

  it("GET de un usuario desactivado → 404", async () => {
    const user = await createUser({ categories: false, withPassword: false, isActive: false });
    const token = await issueLinkToken(user.id, "INVITE");
    expect((await get(`/api/invite/accept?token=${token}`)).status).toBe(404);
  });

  it("POST crea la contraseña y devuelve el correo para entrar", async () => {
    const user = await createUser({ categories: false, withPassword: false });
    const token = await issueLinkToken(user.id, "INVITE");
    const res = await post("/api/invite/accept", { token, password: "invitada-123" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, email: user.email });
    await expect(login(user.email, "invitada-123")).resolves.toBeTruthy();

    const again = await post("/api/invite/accept", { token, password: "invitada-123" });
    expect(again.status).toBe(400);
    expect(again.body.error).toBeTypeOf("string");

    const short = await post("/api/invite/accept", { token: "x", password: "corta" });
    expect(short.status).toBe(400);
    expect(short.body).toEqual({ error: "La contraseña debe tener al menos 8 caracteres" });
  });
});

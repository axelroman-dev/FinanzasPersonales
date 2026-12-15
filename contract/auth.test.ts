import { describe, expect, it } from "vitest";
import {
  call,
  createUser,
  expectShape,
  expectUnauthorized,
  login,
  newSession,
  prisma,
  session,
  webCookie,
} from "./helpers";
import { CORS_ORIGIN } from "./env";

describe("POST /api/token (login de las apps)", () => {
  it("devuelve el par de tokens", async () => {
    const user = await createUser();
    const res = await call("/api/token", { json: { email: user.email, password: user.password } });
    expect(res.status).toBe(200);
    expectShape(res);
    expect(res.body.expiresIn).toBe(900);
  });

  it("acepta el correo con otras mayúsculas", async () => {
    const user = await createUser();
    const res = await call("/api/token", {
      json: { email: user.email.toUpperCase(), password: user.password },
    });
    expect(res.status).toBe(200);
  });

  it("400 con datos inválidos", async () => {
    const res = await call("/api/token", { json: { email: "no-es-correo", password: "" } });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Datos inválidos" });
  });

  it("400 sin cuerpo JSON", async () => {
    const res = await call("/api/token", { method: "POST", body: "no es json" });
    expect(res.status).toBe(400);
  });

  it("401 con contraseña incorrecta", async () => {
    const user = await createUser();
    const res = await call("/api/token", { json: { email: user.email, password: "otra" } });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Credenciales inválidas" });
  });

  it("401 con un correo que no existe", async () => {
    const res = await call("/api/token", {
      json: { email: "nadie@contract.test", password: "x" },
    });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Credenciales inválidas" });
  });

  it("401 si la cuenta está desactivada", async () => {
    const user = await createUser({ isActive: false });
    const res = await call("/api/token", { json: { email: user.email, password: user.password } });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Cuenta desactivada" });
  });

  it("401 con una invitación pendiente (sin contraseña)", async () => {
    const user = await createUser({ password: null });
    const res = await call("/api/token", { json: { email: user.email, password: "x" } });
    expect(res.status).toBe(401);
  });

  it("429 tras 10 intentos desde la misma IP con el mismo correo", async () => {
    const user = await createUser();
    const headers = { "X-Forwarded-For": "10.200.0.1" };
    for (let i = 0; i < 10; i++) {
      const res = await call("/api/token", { headers, json: { email: user.email, password: "x" } });
      expect(res.status).toBe(401);
    }
    const blocked = await call("/api/token", {
      headers,
      json: { email: user.email, password: user.password },
    });
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ error: "Demasiados intentos. Espera unos minutos." });
    // Otra IP sigue pudiendo entrar
    expect((await call("/api/token", { json: { email: user.email, password: user.password } })).status).toBe(200);
  });
});

describe("POST /api/token/refresh", () => {
  it("cambia el refresh token por un par nuevo y el anterior deja de valer", async () => {
    const user = await createUser();
    const pair = await login(user.email, user.password);
    const res = await call("/api/token/refresh", { json: { refreshToken: pair.refreshToken } });
    expect(res.status).toBe(200);
    expectShape(res);
    expect(res.body.refreshToken).not.toBe(pair.refreshToken);

    const again = await call("/api/token/refresh", { json: { refreshToken: pair.refreshToken } });
    expect(again.status).toBe(401);
    expect(again.body).toEqual({ error: "Sesión vencida" });
  });

  it("el access token nuevo sirve", async () => {
    const user = await createUser();
    const pair = await login(user.email, user.password);
    const res = await call("/api/token/refresh", { json: { refreshToken: pair.refreshToken } });
    const me = await call("/api/me", { token: res.body.accessToken });
    expect(me.status).toBe(200);
  });

  it("400 sin refresh token", async () => {
    const res = await call("/api/token/refresh", { json: {} });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Datos inválidos" });
  });

  it("401 con un token desconocido", async () => {
    const res = await call("/api/token/refresh", { json: { refreshToken: "inventado" } });
    expect(res.status).toBe(401);
  });
});

describe("POST /api/token/revoke", () => {
  it("revoca el refresh token", async () => {
    const user = await createUser();
    const pair = await login(user.email, user.password);
    const res = await call("/api/token/revoke", { json: { refreshToken: pair.refreshToken } });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    const refresh = await call("/api/token/refresh", { json: { refreshToken: pair.refreshToken } });
    expect(refresh.status).toBe(401);
  });

  it("responde igual con un token que no existe", async () => {
    const res = await call("/api/token/revoke", { json: { refreshToken: "inventado" } });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it("400 sin refresh token", async () => {
    const res = await call("/api/token/revoke", { json: {} });
    expect(res.status).toBe(400);
  });
});

describe("sesión en la API", () => {
  it("401 sin sesión", async () => {
    expectUnauthorized(await call("/api/me"));
    expectUnauthorized(await call("/api/accounts"));
    expectUnauthorized(await call("/api/accounts", { json: { name: "x" } }));
  });

  it("401 con un token Bearer inválido", async () => {
    expectUnauthorized(await call("/api/me", { token: "no-es-un-jwt" }));
  });

  it("con token Bearer", async () => {
    const s = await newSession();
    const res = await s.call("/api/me");
    expect(res.status).toBe(200);
    expect(res.body.email).toBe(s.user.email);
  });

  it("con la cookie de la web (NextAuth)", async () => {
    const user = await createUser();
    const cookie = await webCookie(user);
    const res = await call("/api/me", { cookie });
    expect(res.status).toBe(200);
    expect(res.body.email).toBe(user.email);
  });

  it("401 si el usuario se desactiva con la sesión abierta", async () => {
    const s = await newSession();
    await prisma.user.update({ where: { id: s.user.id }, data: { isActive: false } });
    expectUnauthorized(await s.call("/api/me"));
  });

  it("401 si el usuario se borra con la sesión abierta", async () => {
    const s = await newSession();
    await prisma.user.delete({ where: { id: s.user.id } });
    expectUnauthorized(await s.call("/api/me"));
  });

  it("401 si la contraseña cambió después de iniciar sesión", async () => {
    const s = await newSession();
    await prisma.user.update({
      where: { id: s.user.id },
      data: { passwordChangedAt: new Date(Date.now() + 1000) },
    });
    expectUnauthorized(await s.call("/api/me"));
  });

  it("el refresh token deja de valer si el usuario se desactiva", async () => {
    const s = await newSession();
    await prisma.user.update({ where: { id: s.user.id }, data: { isActive: false } });
    const res = await call("/api/token/refresh", { json: { refreshToken: s.tokens.refreshToken } });
    expect(res.status).toBe(401);
  });
});

describe("contraseña temporal (mustChangePassword)", () => {
  it("403 en el resto de la API", async () => {
    const s = await newSession({ mustChangePassword: true });
    const res = await s.call("/api/accounts");
    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      error: "Debes cambiar tu contraseña",
      code: "MUST_CHANGE_PASSWORD",
    });
  });

  it("también con la cookie de la web", async () => {
    const user = await createUser({ mustChangePassword: true });
    const cookie = await webCookie(user);
    const res = await call("/api/dashboard", { cookie });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("MUST_CHANGE_PASSWORD");
  });

  it("deja usar /api/me, /api/profile y /api/profile/password", async () => {
    const s = await newSession({ mustChangePassword: true });
    const me = await s.call("/api/me");
    expect(me.status).toBe(200);
    expect(me.body.mustChangePassword).toBe(true);

    const profile = await s.call("/api/profile", { method: "PATCH", json: { name: "Nuevo" } });
    expect(profile.status).toBe(200);

    const pwd = await s.call("/api/profile/password", {
      json: { currentPassword: s.user.password, newPassword: "otra-contraseña-1" },
    });
    expect(pwd.status).toBe(200);
  });

  it("tras cambiarla, con una sesión nueva ya no hay restricción", async () => {
    const s = await newSession({ mustChangePassword: true });
    await s.call("/api/profile/password", {
      json: { currentPassword: s.user.password, newPassword: "otra-contraseña-1" },
    });
    const again = await session({ ...s.user, password: "otra-contraseña-1" });
    const res = await again.call("/api/accounts");
    expect(res.status).toBe(200);
  });
});

describe("rutas públicas", () => {
  it.each([
    ["GET", "/api/public/config"],
    ["GET", "/api/invite/accept?token=x"],
    ["GET", "/api/password/reset?token=x"],
  ])("%s %s no pide sesión", async (method, path) => {
    const res = await call(path, { method });
    expect(res.status).not.toBe(401);
  });
});

describe("CORS (apps nativas)", () => {
  it("responde el preflight de un origen permitido", async () => {
    const res = await call("/api/accounts", {
      method: "OPTIONS",
      headers: {
        Origin: CORS_ORIGIN,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization, content-type",
      },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe(CORS_ORIGIN);
    expect(res.headers.get("access-control-allow-methods")).toBe(
      "GET, POST, PUT, PATCH, DELETE, OPTIONS"
    );
    expect(res.headers.get("access-control-allow-headers")).toBe("Authorization, Content-Type");
    expect(res.headers.get("access-control-max-age")).toBe("600");
    expect(res.headers.get("vary")).toContain("Origin");
  });

  it("agrega los encabezados a las respuestas, también a los errores", async () => {
    const s = await newSession();
    const ok = await s.call("/api/me", { headers: { Origin: CORS_ORIGIN } });
    expect(ok.headers.get("access-control-allow-origin")).toBe(CORS_ORIGIN);
    const unauthorized = await call("/api/me", { headers: { Origin: CORS_ORIGIN } });
    expect(unauthorized.status).toBe(401);
    expect(unauthorized.headers.get("access-control-allow-origin")).toBe(CORS_ORIGIN);
  });

  it("no los agrega para un origen no permitido", async () => {
    const s = await newSession();
    const res = await s.call("/api/me", { headers: { Origin: "https://otro.example" } });
    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });
});

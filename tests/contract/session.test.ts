import { describe, expect, it } from "vitest";
import { API_URL, bearer, get, post, randomIp, type Session } from "./helpers/http";
import { createUser, login, loggedInUser, prisma } from "./helpers/fixtures";
import { errorBody, me, okBody, tokenPair } from "./helpers/schemas";

/**
 * Las dos formas de sesión: tokens (apps nativas, /api/token) y la cookie de
 * NextAuth (web). La de cookie cambia a propósito en la fase 3 del plan.
 */

describe("POST /api/token (login de las apps)", () => {
  it("con credenciales válidas entrega el par de tokens", async () => {
    const user = await createUser();
    const res = await post("/api/token", { email: user.email, password: user.password });
    expect(res.status).toBe(200);
    tokenPair.parse(res.body);
    expect(res.body.expiresIn).toBe(900);

    const meRes = await get("/api/me", { session: bearer(res.body.accessToken) });
    expect(meRes.status).toBe(200);
    expect(me.parse(meRes.body).email).toBe(user.email);
  });

  it("el correo no distingue mayúsculas", async () => {
    const user = await createUser();
    const res = await post("/api/token", { email: user.email.toUpperCase(), password: user.password });
    expect(res.status).toBe(200);
  });

  it("datos mal formados → 400", async () => {
    for (const body of [{}, { email: "no-es-correo", password: "x" }, { email: "a@b.co", password: "" }]) {
      const res = await post("/api/token", body);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "Datos inválidos" });
    }
    const raw = await fetch(`${API_URL}/api/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": randomIp() },
      body: "{no es json",
    });
    expect(raw.status).toBe(400);
  });

  it("contraseña incorrecta o correo desconocido → 401", async () => {
    const user = await createUser();
    for (const body of [
      { email: user.email, password: "incorrecta" },
      { email: "nadie@contract.test", password: "x" },
    ]) {
      const res = await post("/api/token", body);
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: "Credenciales inválidas" });
    }
  });

  it("invitación pendiente (sin contraseña) → 401", async () => {
    const user = await createUser({ withPassword: false });
    const res = await post("/api/token", { email: user.email, password: "lo-que-sea" });
    expect(res.status).toBe(401);
  });

  it("cuenta desactivada → 401 «Cuenta desactivada»", async () => {
    const user = await createUser({ isActive: false });
    const res = await post("/api/token", { email: user.email, password: user.password });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Cuenta desactivada" });
  });

  it("demasiados intentos desde la misma IP y correo → 429", async () => {
    const user = await createUser();
    const opts = { headers: { "X-Forwarded-For": randomIp() } };
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      statuses.push((await post("/api/token", { email: user.email, password: "mal" }, opts)).status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
    expect(statuses[10]).toBe(429);
    // Otra IP no está bloqueada
    expect((await post("/api/token", { email: user.email, password: user.password })).status).toBe(200);
  });
});

describe("POST /api/token/refresh", () => {
  it("cambia el refresh token por un par nuevo; el anterior deja de valer", async () => {
    const user = await createUser();
    const first = await login(user.email, user.password);

    const res = await post("/api/token/refresh", { refreshToken: first.refreshToken });
    expect(res.status).toBe(200);
    const second = tokenPair.parse(res.body);
    expect(second.refreshToken).not.toBe(first.refreshToken);
    expect((await get("/api/me", { session: bearer(second.accessToken) })).status).toBe(200);

    // Reusar el anterior anula toda la familia (también el nuevo)
    const reuse = await post("/api/token/refresh", { refreshToken: first.refreshToken });
    expect(reuse.status).toBe(401);
    expect(reuse.body).toEqual({ error: "Sesión vencida" });
    const after = await post("/api/token/refresh", { refreshToken: second.refreshToken });
    expect(after.status).toBe(401);
  });

  it("token desconocido → 401; cuerpo inválido → 400", async () => {
    expect((await post("/api/token/refresh", { refreshToken: "no-existe" })).status).toBe(401);
    const bad = await post("/api/token/refresh", {});
    expect(bad.status).toBe(400);
    expect(bad.body).toEqual({ error: "Datos inválidos" });
  });

  it("tras cambiar la contraseña, el refresh ya no sirve", async () => {
    const user = await loggedInUser();
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordChangedAt: new Date(Date.now() + 1000) },
    });
    const res = await post("/api/token/refresh", { refreshToken: user.tokens.refreshToken });
    expect(res.status).toBe(401);
  });

  it("si el usuario se desactiva, el refresh ya no sirve", async () => {
    const user = await loggedInUser();
    await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });
    const res = await post("/api/token/refresh", { refreshToken: user.tokens.refreshToken });
    expect(res.status).toBe(401);
  });
});

describe("POST /api/token/revoke", () => {
  it("cierra la sesión: el refresh token ya no sirve", async () => {
    const user = await loggedInUser();
    const res = await post("/api/token/revoke", { refreshToken: user.tokens.refreshToken });
    expect(res.status).toBe(200);
    okBody.parse(res.body);
    const refresh = await post("/api/token/refresh", { refreshToken: user.tokens.refreshToken });
    expect(refresh.status).toBe(401);
  });

  it("responde igual aunque el token no exista; cuerpo inválido → 400", async () => {
    expect((await post("/api/token/revoke", { refreshToken: "no-existe" })).body).toEqual({ ok: true });
    const bad = await post("/api/token/revoke", { refreshToken: "" });
    expect(bad.status).toBe(400);
    errorBody.parse(bad.body);
  });
});

/**
 * Login web por cookie (NextAuth). En la fase 3 la web pasa a tokens y estos
 * tests se reemplazan por los de la cookie del refresh token.
 */
async function cookieLogin(email: string, password: string): Promise<Session | null> {
  const ip = randomIp();
  const csrfRes = await fetch(`${API_URL}/api/auth/csrf`, { headers: { "X-Forwarded-For": ip } });
  const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
  // El proxy y la ruta ponen cada uno su cookie de CSRF: vale la última
  const jar = new Map<string, string>();
  for (const c of csrfRes.headers.getSetCookie()) {
    const pair = c.split(";")[0];
    jar.set(pair.slice(0, pair.indexOf("=")), pair);
  }
  const csrfCookies = [...jar.values()];

  const res = await fetch(`${API_URL}/api/auth/callback/credentials`, {
    method: "POST",
    redirect: "manual",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: csrfCookies.join("; "),
      "X-Forwarded-For": ip,
    },
    body: new URLSearchParams({ csrfToken, email, password, callbackUrl: API_URL }),
  });
  const session = res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .find((c) => /^(__Secure-)?authjs\.session-token=/.test(c));
  return session ? { headers: { Cookie: session } } : null;
}

describe("sesión web por cookie (NextAuth)", () => {
  it("con la cookie se accede a la API", async () => {
    const user = await createUser();
    const session = await cookieLogin(user.email, user.password);
    expect(session).not.toBeNull();
    const res = await get("/api/me", { session: session! });
    expect(res.status).toBe(200);
    expect(me.parse(res.body).email).toBe(user.email);
    expect((await get("/api/accounts", { session: session! })).status).toBe(200);
  });

  it("credenciales incorrectas: sin cookie de sesión", async () => {
    const user = await createUser();
    expect(await cookieLogin(user.email, "incorrecta")).toBeNull();
  });

  it("con contraseña por cambiar → 403 MUST_CHANGE_PASSWORD", async () => {
    const user = await createUser({ mustChangePassword: true });
    const session = await cookieLogin(user.email, user.password);
    const res = await get("/api/accounts", { session: session! });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("MUST_CHANGE_PASSWORD");
  });

  it("usuario desactivado después del login → 401", async () => {
    const user = await createUser();
    const session = await cookieLogin(user.email, user.password);
    await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });
    expect((await get("/api/me", { session: session! })).status).toBe(401);
  });
});

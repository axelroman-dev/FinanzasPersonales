import { describe, expect, it } from "vitest";
import { API_URL, bearer, get, post, randomIp } from "./helpers/http";
import { createUser, login, loggedInUser, prisma } from "./helpers/fixtures";
import { errorBody, me, okBody, tokenPair } from "./helpers/schemas";

/**
 * La sesión con tokens (/api/token): las apps nativas mandan el refresh token
 * en el cuerpo; la web, en una cookie (desde la fase 3 del plan, que
 * reemplazó la cookie de NextAuth).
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
 * Sesión de la web (fase 3): el mismo /api/token con el encabezado
 * X-Web-Session. El refresh token va en una cookie httpOnly limitada a
 * /api/token y nunca en el cuerpo; la API se usa con el access token.
 */
const WEB = { "X-Web-Session": "1" };

/** La cookie del refresh token que puso la respuesta, con sus atributos */
function refreshCookie(headers: Headers): { pair: string; attrs: string } | null {
  const raw = headers.getSetCookie().find((c) => c.startsWith("finanzas_refresh="));
  if (!raw) return null;
  const [pair, ...attrs] = raw.split(";").map((p) => p.trim());
  return { pair, attrs: attrs.join("; ").toLowerCase() };
}

async function webLogin(email: string, password: string) {
  const res = await post("/api/token", { email, password }, { headers: WEB });
  return { res, cookie: refreshCookie(res.headers) };
}

describe("sesión web (refresh token en cookie)", () => {
  it("el login entrega el access token y pone la cookie, sin el refresh token en el cuerpo", async () => {
    const user = await createUser();
    const { res, cookie } = await webLogin(user.email, user.password);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(["accessToken", "expiresIn"]);
    expect(res.body.expiresIn).toBe(900);
    expect(cookie).not.toBeNull();
    expect(cookie!.attrs).toContain("httponly");
    expect(cookie!.attrs).toContain("samesite=strict");
    expect(cookie!.attrs).toContain("path=/api/token");
    expect(cookie!.attrs).toMatch(/max-age=2592000/);
    // Sin HTTPS (este servidor de prueba) no es Secure; detrás de un proxy con HTTPS, sí
    expect(cookie!.attrs).not.toContain("secure");

    const me1 = await get("/api/me", { session: bearer(res.body.accessToken) });
    expect(me1.status).toBe(200);
    expect(me.parse(me1.body).email).toBe(user.email);
  });

  it("detrás de un proxy con HTTPS la cookie es Secure", async () => {
    const user = await createUser();
    const res = await post(
      "/api/token",
      { email: user.email, password: user.password },
      { headers: { ...WEB, "X-Forwarded-Proto": "https" } }
    );
    expect(refreshCookie(res.headers)!.attrs).toContain("secure");
  });

  it("credenciales incorrectas → 401 sin cookie", async () => {
    const user = await createUser();
    const { res, cookie } = await webLogin(user.email, "incorrecta");
    expect(res.status).toBe(401);
    expect(cookie).toBeNull();
  });

  it("la renovación usa la cookie, la cambia y la anterior deja de valer", async () => {
    const user = await createUser();
    const { cookie } = await webLogin(user.email, user.password);
    const res = await post("/api/token/refresh", {}, { headers: { ...WEB, Cookie: cookie!.pair } });
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(["accessToken", "expiresIn"]);
    const next = refreshCookie(res.headers);
    expect(next!.pair).not.toBe(cookie!.pair);
    expect((await get("/api/me", { session: bearer(res.body.accessToken) })).status).toBe(200);

    // Reusar la anterior anula la sesión (y borra la cookie)
    const reused = await post("/api/token/refresh", {}, { headers: { ...WEB, Cookie: cookie!.pair } });
    expect(reused.status).toBe(401);
    errorBody.parse(reused.body);
    expect(refreshCookie(reused.headers)!.attrs).toMatch(/max-age=0/);
    const after = await post("/api/token/refresh", {}, { headers: { ...WEB, Cookie: next!.pair } });
    expect(after.status).toBe(401);
  });

  it("renovación sin cookie → 401", async () => {
    const res = await post("/api/token/refresh", {}, { headers: WEB });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Sesión vencida" });
  });

  it("sin el encabezado de la web la cookie no cuenta: rige el contrato de las apps", async () => {
    const user = await createUser();
    const { cookie } = await webLogin(user.email, user.password);
    const res = await post("/api/token/refresh", {}, { headers: { Cookie: cookie!.pair } });
    expect(res.status).toBe(400);
  });

  it("la cookie sola no da acceso a la API", async () => {
    const user = await createUser();
    const { cookie } = await webLogin(user.email, user.password);
    expect((await get("/api/me", { headers: { Cookie: cookie!.pair } })).status).toBe(401);
  });

  it("el cierre de sesión anula la sesión y borra la cookie", async () => {
    const user = await createUser();
    const { cookie } = await webLogin(user.email, user.password);
    const res = await post("/api/token/revoke", {}, { headers: { ...WEB, Cookie: cookie!.pair } });
    expect(res.status).toBe(200);
    okBody.parse(res.body);
    expect(refreshCookie(res.headers)!.attrs).toMatch(/max-age=0/);
    const refresh = await post("/api/token/refresh", {}, { headers: { ...WEB, Cookie: cookie!.pair } });
    expect(refresh.status).toBe(401);
  });

  it("cerrar sesión sin cookie responde igual", async () => {
    const res = await post("/api/token/revoke", {}, { headers: WEB });
    expect(res.status).toBe(200);
    okBody.parse(res.body);
  });

  it("con contraseña por cambiar el access token da 403 MUST_CHANGE_PASSWORD", async () => {
    const user = await createUser({ mustChangePassword: true });
    const { res } = await webLogin(user.email, user.password);
    const accounts = await get("/api/accounts", { session: bearer(res.body.accessToken) });
    expect(accounts.status).toBe(403);
    expect(accounts.body.code).toBe("MUST_CHANGE_PASSWORD");
  });

  it("si el usuario se desactiva, la cookie ya no renueva", async () => {
    const user = await createUser();
    const { cookie } = await webLogin(user.email, user.password);
    await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });
    const res = await post("/api/token/refresh", {}, { headers: { ...WEB, Cookie: cookie!.pair } });
    expect(res.status).toBe(401);
  });
});

describe("NextAuth ya no existe", () => {
  it("sus rutas no responden como públicas", async () => {
    for (const path of ["/api/auth/session", "/api/auth/csrf"]) {
      expect((await get(path)).status, path).toBe(401);
    }
  });
});

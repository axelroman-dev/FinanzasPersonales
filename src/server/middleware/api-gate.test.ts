import { beforeEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { signAccessToken } from "@/lib/access-token";
import { apiGate, type CookieSession } from "./api-gate";

beforeEach(() => {
  vi.stubEnv("NEXTAUTH_SECRET", "test-secret");
});

function appWith(cookieSession?: (h: Headers) => Promise<CookieSession | null>) {
  const app = new Hono();
  app.use(apiGate({ cookieSession }));
  app.all("*", (c) => c.json({ ok: true }));
  return app;
}

async function bearer(mustChangePassword = false) {
  const token = await signAccessToken({ userId: "u1", role: "USER", mustChangePassword, authAt: Date.now() });
  return { Authorization: `Bearer ${token}` };
}

describe("apiGate", () => {
  it("las rutas públicas pasan sin sesión", async () => {
    const app = appWith();
    for (const path of ["/api/auth/session", "/api/token", "/api/token/refresh", "/api/register", "/api/register/verify", "/api/password/forgot", "/api/invite/accept", "/api/public/config"]) {
      expect((await app.request(path, { method: "POST" })).status, path).toBe(200);
    }
  });

  it("sin sesión → 401", async () => {
    const res = await appWith().request("/api/categories");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Unauthorized" });
  });

  it("token inválido → 401, aunque haya cookie", async () => {
    const app = appWith(async () => ({ mustChangePassword: false }));
    const res = await app.request("/api/categories", { headers: { Authorization: "Bearer basura" } });
    expect(res.status).toBe(401);
  });

  it("token válido o cookie válida → pasa", async () => {
    expect((await appWith().request("/api/categories", { headers: await bearer() })).status).toBe(200);
    const app = appWith(async () => ({ mustChangePassword: false }));
    expect((await app.request("/api/categories")).status).toBe(200);
  });

  it("debe cambiar la contraseña: 403 salvo profile y me", async () => {
    const headers = await bearer(true);
    const app = appWith();
    const blocked = await app.request("/api/categories", { headers });
    expect(blocked.status).toBe(403);
    expect(await blocked.json()).toEqual({ error: "Debes cambiar tu contraseña", code: "MUST_CHANGE_PASSWORD" });
    for (const path of ["/api/me", "/api/profile", "/api/profile/password"]) {
      expect((await app.request(path, { headers })).status, path).toBe(200);
    }
    // Un prefijo parecido no cuenta
    expect((await app.request("/api/profiles", { headers })).status).toBe(403);

    const cookieApp = appWith(async () => ({ mustChangePassword: true }));
    expect((await cookieApp.request("/api/categories")).status).toBe(403);
  });
});

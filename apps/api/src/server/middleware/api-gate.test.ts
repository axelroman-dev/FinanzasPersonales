import { beforeEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { signAccessToken } from "@finanzas/api/lib/access-token";
import { apiGate } from "./api-gate";

beforeEach(() => {
  vi.stubEnv("NEXTAUTH_SECRET", "test-secret");
});

function gated() {
  const app = new Hono();
  app.use(apiGate());
  app.all("*", (c) => c.json({ ok: true }));
  return app;
}

async function bearer(mustChangePassword = false) {
  const token = await signAccessToken({ userId: "u1", role: "USER", mustChangePassword, authAt: Date.now() });
  return { Authorization: `Bearer ${token}` };
}

describe("apiGate", () => {
  it("las rutas públicas pasan sin sesión", async () => {
    const app = gated();
    for (const path of ["/api/token", "/api/token/refresh", "/api/token/revoke", "/api/register", "/api/register/verify", "/api/password/forgot", "/api/invite/accept", "/api/public/config"]) {
      expect((await app.request(path, { method: "POST" })).status, path).toBe(200);
    }
  });

  it("sin sesión → 401, también en lo que era de NextAuth", async () => {
    for (const path of ["/api/categories", "/api/auth/session"]) {
      const res = await gated().request(path);
      expect(res.status, path).toBe(401);
      expect(await res.json()).toEqual({ error: "Unauthorized" });
    }
  });

  it("token inválido → 401", async () => {
    const res = await gated().request("/api/categories", { headers: { Authorization: "Bearer basura" } });
    expect(res.status).toBe(401);
  });

  it("una cookie sola no es sesión", async () => {
    const res = await gated().request("/api/categories", {
      headers: { Cookie: "finanzas_refresh=algo; authjs.session-token=algo" },
    });
    expect(res.status).toBe(401);
  });

  it("token válido → pasa", async () => {
    expect((await gated().request("/api/categories", { headers: await bearer() })).status).toBe(200);
  });

  it("debe cambiar la contraseña: 403 salvo profile y me", async () => {
    const headers = await bearer(true);
    const app = gated();
    const blocked = await app.request("/api/categories", { headers });
    expect(blocked.status).toBe(403);
    expect(await blocked.json()).toEqual({ error: "Debes cambiar tu contraseña", code: "MUST_CHANGE_PASSWORD" });
    for (const path of ["/api/me", "/api/profile", "/api/profile/password"]) {
      expect((await app.request(path, { headers })).status, path).toBe(200);
    }
    // Un prefijo parecido no cuenta
    expect((await app.request("/api/profiles", { headers })).status).toBe(403);
  });
});

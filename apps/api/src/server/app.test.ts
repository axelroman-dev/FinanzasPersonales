import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@finanzas/api/lib/auth";

// La sesión se resuelve con userFromHeaders: aquí se simula por header
const userFromHeaders = vi.fn<(h: Headers) => Promise<SessionUser | null>>();
vi.mock("@finanzas/api/lib/auth", () => ({ userFromHeaders: (h: Headers) => userFromHeaders(h) }));

const { Hono } = await import("hono");
const { requireAdmin, requireUser } = await import("./middleware/session");
const { jsonBody } = await import("./validate");
const { z } = await import("zod");
const { app } = await import("./app");

function user(role: "USER" | "ADMIN" = "USER"): SessionUser {
  return { id: "u1", role } as SessionUser;
}

beforeEach(() => {
  userFromHeaders.mockReset();
});

describe("requireUser / requireAdmin", () => {
  const test = new Hono()
    .get("/user", requireUser, (c) => c.json({ id: c.var.user.id }))
    .get("/admin", requireAdmin, (c) => c.json({ id: c.var.user.id }))
    .get("/twice", requireUser, requireAdmin, (c) => c.json({ ok: true }));

  it("sin sesión → 401", async () => {
    userFromHeaders.mockResolvedValue(null);
    for (const path of ["/user", "/admin"]) {
      const res = await test.request(path);
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "Unauthorized" });
    }
  });

  it("usuario normal: pasa en requireUser, 403 en requireAdmin", async () => {
    userFromHeaders.mockResolvedValue(user());
    expect(await (await test.request("/user")).json()).toEqual({ id: "u1" });
    const res = await test.request("/admin");
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Forbidden" });
  });

  it("admin pasa; la sesión se consulta una vez por petición", async () => {
    userFromHeaders.mockResolvedValue(user("ADMIN"));
    expect((await test.request("/twice")).status).toBe(200);
    expect(userFromHeaders).toHaveBeenCalledTimes(1);
  });
});

describe("jsonBody", () => {
  const schema = z.object({ name: z.string().min(1) });
  const test = new Hono()
    .post("/plain", jsonBody(schema), (c) => c.json(c.req.valid("json")))
    .post("/details", jsonBody(schema, { details: true }), (c) => c.json(c.req.valid("json")));

  it("deja el body validado", async () => {
    const res = await test.request("/plain", { method: "POST", body: JSON.stringify({ name: "x", extra: 1 }), headers: { "Content-Type": "application/json" } });
    expect(await res.json()).toEqual({ name: "x" });
  });

  it("lee el JSON aunque no venga el Content-Type", async () => {
    const res = await test.request("/plain", { method: "POST", body: JSON.stringify({ name: "x" }) });
    expect(res.status).toBe(200);
  });

  it("JSON mal formado o inválido → 400, con details si se piden", async () => {
    const bad = await test.request("/plain", { method: "POST", body: "{no" });
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: "Datos inválidos" });

    const invalid = await test.request("/details", { method: "POST", body: JSON.stringify({ name: "" }) });
    expect(invalid.status).toBe(400);
    const body = await invalid.json();
    expect(body.error).toBe("Datos inválidos");
    expect(body.details.name._errors.length).toBeGreaterThan(0);
  });

  it("error: mensaje propio a partir de los problemas del esquema", async () => {
    const custom = new Hono().post(
      "/",
      jsonBody(schema, { error: (issues) => (issues.length ? `campo ${String(issues[0].path[0])}` : "no es JSON") }),
      (c) => c.json({ ok: true })
    );
    const invalid = await custom.request("/", { method: "POST", body: JSON.stringify({ name: "" }) });
    expect(await invalid.json()).toEqual({ error: "campo name" });
    const broken = await custom.request("/", { method: "POST", body: "{no" });
    expect(await broken.json()).toEqual({ error: "no es JSON" });
  });
});

describe("app", () => {
  // El filtro de sesión (api-gate) va primero: sin un token válido, 401
  async function bearer() {
    vi.stubEnv("NEXTAUTH_SECRET", "test-secret");
    const { signAccessToken } = await import("@finanzas/api/lib/access-token");
    const token = await signAccessToken({ userId: "u1", role: "USER", mustChangePassword: false, authAt: Date.now() });
    return { Authorization: `Bearer ${token}` };
  }

  it("sin token, cualquier ruta no pública → 401 (antes que 404 o 405)", async () => {
    for (const [path, method] of [["/api/no-existe", "GET"], ["/api/categories", "PUT"]]) {
      const res = await app.request(path, { method });
      expect(res.status, path).toBe(401);
    }
  });

  it("ruta desconocida → 404 en JSON", async () => {
    const res = await app.request("/api/no-existe", { headers: await bearer() });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "No encontrado" });
  });

  it("método no registrado en una ruta existente → 405 con Allow", async () => {
    userFromHeaders.mockResolvedValue(user());
    const res = await app.request("/api/categories", { method: "PUT", headers: await bearer() });
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toContain("POST");
  });

  it("las rutas de categories piden sesión", async () => {
    userFromHeaders.mockResolvedValue(null);
    expect((await app.request("/api/categories")).status).toBe(401);
    expect((await app.request("/api/categories/x", { method: "DELETE" })).status).toBe(401);
  });
});

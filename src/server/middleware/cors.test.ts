import { describe, expect, it } from "vitest";
import { Hono } from "hono";
import { cors } from "./cors";

const ORIGIN = "http://tauri.localhost";

function app() {
  const a = new Hono();
  a.use(cors(() => [ORIGIN]));
  a.get("/api/ok", (c) => c.json({ ok: true }));
  a.get("/api/boom", () => {
    throw new Error("boom");
  });
  a.onError((_e, c) => c.json({ error: "Error del servidor" }, 500));
  return a;
}

describe("cors", () => {
  it("responde el preflight de un origen permitido", async () => {
    const res = await app().request("/api/ok", { method: "OPTIONS", headers: { Origin: ORIGIN } });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(res.headers.get("access-control-allow-headers")).toBe("Authorization, Content-Type");
    expect(res.headers.get("vary")).toBe("Origin");
  });

  it("agrega los encabezados a respuestas normales y de error", async () => {
    for (const path of ["/api/ok", "/api/boom", "/api/no-existe"]) {
      const res = await app().request(path, { headers: { Origin: ORIGIN } });
      expect(res.headers.get("access-control-allow-origin"), path).toBe(ORIGIN);
    }
  });

  it("un origen no permitido no recibe encabezados ni preflight", async () => {
    const res = await app().request("/api/ok", { method: "OPTIONS", headers: { Origin: "https://evil.example" } });
    expect(res.status).not.toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
    const get = await app().request("/api/ok", { headers: { Origin: "https://evil.example" } });
    expect(get.headers.get("access-control-allow-origin")).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { api, get } from "./helpers/http";
import { loggedInUser } from "./helpers/fixtures";

/**
 * CORS de las apps nativas: solo los orígenes de CORS_ORIGINS (el servidor de
 * prueba permite http://tauri.localhost, ver server.env).
 */

const ALLOWED = "http://tauri.localhost";
const OTHER = "https://evil.example";

describe("CORS", () => {
  it("preflight de un origen permitido → 204 con los encabezados", async () => {
    const res = await api("OPTIONS", "/api/accounts", {
      headers: {
        Origin: ALLOWED,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization, content-type",
      },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe(ALLOWED);
    expect(res.headers.get("access-control-allow-methods")).toBe("GET, POST, PUT, PATCH, DELETE, OPTIONS");
    expect(res.headers.get("access-control-allow-headers")).toBe("Authorization, Content-Type");
    expect(res.headers.get("access-control-max-age")).toBe("600");
    expect(res.headers.get("vary")).toContain("Origin");
  });

  it("el preflight no pide sesión, también en rutas públicas", async () => {
    const res = await api("OPTIONS", "/api/token", {
      headers: { Origin: ALLOWED, "Access-Control-Request-Method": "POST" },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe(ALLOWED);
  });

  it("un origen no permitido no recibe encabezados CORS", async () => {
    const res = await api("OPTIONS", "/api/accounts", {
      headers: { Origin: OTHER, "Access-Control-Request-Method": "GET" },
    });
    expect(res.headers.get("access-control-allow-origin")).toBeNull();

    const user = await loggedInUser({ categories: false });
    const getRes = await get("/api/me", { session: user.session, headers: { Origin: OTHER } });
    expect(getRes.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("las respuestas normales llevan los encabezados para un origen permitido", async () => {
    const user = await loggedInUser({ categories: false });
    const res = await get("/api/me", { session: user.session, headers: { Origin: ALLOWED } });
    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-allow-origin")).toBe(ALLOWED);
  });

  it("también los errores (401) los llevan, para que la app pueda leerlos", async () => {
    const res = await get("/api/me", { headers: { Origin: ALLOWED } });
    expect(res.status).toBe(401);
    expect(res.headers.get("access-control-allow-origin")).toBe(ALLOWED);
  });
});

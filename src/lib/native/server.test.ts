import { afterEach, describe, expect, it, vi } from "vitest";
import { checkServer, getServerUrl, parseServerUrl } from "./server";

describe("parseServerUrl", () => {
  it("agrega https:// y quita la / final", () => {
    expect(parseServerUrl(" finanzas.example.com/ ")).toEqual({ ok: true, url: "https://finanzas.example.com" });
  });

  it("respeta el puerto y una subruta", () => {
    expect(parseServerUrl("https://192.168.1.10:8443/finanzas/")).toEqual({
      ok: true,
      url: "https://192.168.1.10:8443/finanzas",
    });
  });

  it("http solo en esta computadora, para pruebas", () => {
    expect(parseServerUrl("http://localhost:3000")).toEqual({ ok: true, url: "http://localhost:3000" });
    expect(parseServerUrl("http://127.0.0.1:3000").ok).toBe(true);
    expect(parseServerUrl("http://[::1]:3000").ok).toBe(true);
    expect(parseServerUrl("http://192.168.1.10:3000").ok).toBe(false);
    expect(parseServerUrl("http://finanzas.example.com").ok).toBe(false);
  });

  it("rechaza vacíos, otros protocolos y credenciales", () => {
    expect(parseServerUrl("").ok).toBe(false);
    expect(parseServerUrl("ftp://x.com").ok).toBe(false);
    expect(parseServerUrl("https://user:pw@x.com").ok).toBe(false);
    expect(parseServerUrl("https://x.com/?a=1").ok).toBe(false);
  });
});

describe("getServerUrl", () => {
  afterEach(() => vi.unstubAllGlobals());

  const withSaved = (saved: string | null, href = "tauri://localhost/") =>
    vi.stubGlobal("window", { localStorage: { getItem: () => saved }, location: new URL(href) });

  it("devuelve el guardado", () => {
    withSaved("https://finanzas.example.com");
    expect(getServerUrl()).toBe("https://finanzas.example.com");
  });

  it("ignora uno guardado que ya no se acepta", () => {
    withSaved("http://192.168.1.10:3000");
    expect(getServerUrl()).toBeNull();
  });

  it("sin guardado, la app instalada no sugiere nada", () => {
    withSaved(null);
    expect(getServerUrl()).toBeNull();
    withSaved(null, "http://tauri.localhost/login/");
    expect(getServerUrl()).toBeNull();
  });

  it("sin guardado, en `tauri dev` sugiere el servidor de desarrollo que carga la página", () => {
    withSaved(null, "http://localhost:3000/login/");
    expect(getServerUrl()).toBe("http://localhost:3000");
  });
});

describe("checkServer", () => {
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

  it("acepta un servidor de la app", async () => {
    const res = await checkServer("https://a", async () => json(200, { allowRegistration: false, canResetPassword: true }));
    expect(res).toEqual({ ok: true });
  });

  it("rechaza otra cosa que responde", async () => {
    const res = await checkServer("https://a", async () => json(200, { hola: 1 }));
    expect(res.ok).toBe(false);
  });

  it("explica cuando no hay conexión (o CORS)", async () => {
    const res = await checkServer("https://a", async () => {
      throw new TypeError("Load failed");
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("CORS_ORIGINS");
  });
});

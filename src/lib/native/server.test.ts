import { describe, expect, it } from "vitest";
import { checkServer, isInsecureServer, parseServerUrl } from "./server";

describe("parseServerUrl", () => {
  it("agrega https:// y quita la / final", () => {
    expect(parseServerUrl(" finanzas.example.com/ ")).toEqual({ ok: true, url: "https://finanzas.example.com" });
  });

  it("respeta http://, el puerto y una subruta", () => {
    expect(parseServerUrl("http://192.168.1.10:3000/finanzas/")).toEqual({
      ok: true,
      url: "http://192.168.1.10:3000/finanzas",
    });
  });

  it("rechaza vacíos, otros protocolos y credenciales", () => {
    expect(parseServerUrl("").ok).toBe(false);
    expect(parseServerUrl("ftp://x.com").ok).toBe(false);
    expect(parseServerUrl("https://user:pw@x.com").ok).toBe(false);
    expect(parseServerUrl("https://x.com/?a=1").ok).toBe(false);
  });
});

describe("isInsecureServer", () => {
  it("http solo es aceptable en esta computadora", () => {
    expect(isInsecureServer("http://192.168.1.10:3000")).toBe(true);
    expect(isInsecureServer("http://localhost:3000")).toBe(false);
    expect(isInsecureServer("https://finanzas.example.com")).toBe(false);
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

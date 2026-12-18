import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Hono } from "hono";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { serveSite } from "./static";

let dir: string;
let app: Hono;

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), "finanzas-spa-"));
  writeFileSync(path.join(dir, "index.html"), "<p>app</p>");
  writeFileSync(path.join(dir, "favicon.svg"), "<svg/>");
  mkdirSync(path.join(dir, "_app", "immutable"), { recursive: true });
  writeFileSync(path.join(dir, "_app", "immutable", "c3d4.js"), "1");
  // Fuera de la carpeta servida
  writeFileSync(path.join(path.dirname(dir), "finanzas-secreto.txt"), "secreto");
  app = new Hono();
  serveSite(app, dir);
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
  rmSync(path.join(path.dirname(dir), "finanzas-secreto.txt"), { force: true });
});

const get = (p: string, method = "GET") => app.request(`http://localhost${p}`, { method });

describe("serveSite", () => {
  it("cualquier ruta de la app responde index.html, sin caché", async () => {
    for (const p of ["/", "/accounts/", "/accounts", "/admin/users/?x=1"]) {
      const res = await get(p);
      expect(res.status, p).toBe(200);
      expect(await res.text(), p).toBe("<p>app</p>");
      expect(res.headers.get("cache-control"), p).toBe("no-cache");
    }
  });

  it("sirve los archivos que existen", async () => {
    const res = await get("/favicon.svg");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("<svg/>");
  });

  it("lo de /_app/immutable se guarda en caché un año", async () => {
    const res = await get("/_app/immutable/c3d4.js");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("immutable");
  });

  it("un archivo que no existe sigue siendo 404, y solo GET y HEAD", async () => {
    expect((await get("/_app/immutable/no-existe.js")).status).toBe(404);
    expect((await get("/accounts/", "POST")).status).toBe(404);
  });

  it("no sale de la carpeta servida", async () => {
    for (const p of ["/../finanzas-secreto.txt", "/%2e%2e/finanzas-secreto.txt", "/..%2ffinanzas-secreto.txt"]) {
      const res = await get(p);
      expect(await res.text(), p).not.toContain("secreto");
    }
  });
});

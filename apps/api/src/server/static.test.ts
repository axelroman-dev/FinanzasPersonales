import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Hono } from "hono";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { serveSite } from "./static";

let dir: string;
let app: Hono;

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), "finanzas-static-"));
  writeFileSync(path.join(dir, "index.html"), "<p>inicio</p>");
  writeFileSync(path.join(dir, "404.html"), "<p>no existe</p>");
  mkdirSync(path.join(dir, "login"));
  writeFileSync(path.join(dir, "login", "index.html"), "<p>login</p>");
  mkdirSync(path.join(dir, "_next", "static", "chunks"), { recursive: true });
  writeFileSync(path.join(dir, "_next", "static", "chunks", "a1b2.js"), "1");
  // Fuera de la carpeta servida
  writeFileSync(path.join(path.dirname(dir), "finanzas-secreto.txt"), "secreto");
  app = new Hono();
  serveSite(app, dir);
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
  rmSync(path.join(path.dirname(dir), "finanzas-secreto.txt"), { force: true });
});

const get = (p: string) => app.request(`http://localhost${p}`);

describe("serveSite", () => {
  it("sirve las páginas como carpeta/index.html, sin caché", async () => {
    const res = await get("/login/");
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("<p>login</p>");
    expect(res.headers.get("cache-control")).toBe("no-cache");
    expect(await (await get("/")).text()).toBe("<p>inicio</p>");
  });

  it("sin la barra final redirige a la página, con la query", async () => {
    const res = await get("/login?callbackUrl=%2Freports");
    expect(res.status).toBe(308);
    expect(res.headers.get("location")).toBe("/login/?callbackUrl=%2Freports");
  });

  it("lo de /_next/static se guarda en caché un año", async () => {
    const res = await get("/_next/static/chunks/a1b2.js");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("immutable");
  });

  it("lo que no existe responde el 404.html con estado 404", async () => {
    for (const p of ["/no-existe", "/no-existe/", "/login/otra.js"]) {
      const res = await get(p);
      expect(res.status, p).toBe(404);
      expect(await res.text()).toBe("<p>no existe</p>");
    }
  });

  it("no sale de la carpeta servida", async () => {
    for (const p of ["/../finanzas-secreto.txt", "/%2e%2e/finanzas-secreto.txt", "/..%2ffinanzas-secreto.txt"]) {
      const res = await get(p);
      expect(await res.text(), p).not.toContain("secreto");
    }
  });

  it("solo GET y HEAD", async () => {
    const res = await app.request("http://localhost/login/", { method: "POST" });
    expect(res.status).toBe(404);
  });
});

describe("serveSite con una SPA (sin 404.html)", () => {
  let spaDir: string;
  let spa: Hono;

  beforeAll(() => {
    spaDir = mkdtempSync(path.join(tmpdir(), "finanzas-spa-"));
    writeFileSync(path.join(spaDir, "index.html"), "<p>app</p>");
    mkdirSync(path.join(spaDir, "_app", "immutable"), { recursive: true });
    writeFileSync(path.join(spaDir, "_app", "immutable", "c3d4.js"), "1");
    spa = new Hono();
    serveSite(spa, spaDir);
  });

  afterAll(() => rmSync(spaDir, { recursive: true, force: true }));

  const getSpa = (p: string, method = "GET") => spa.request(`http://localhost${p}`, { method });

  it("cualquier ruta de la app responde index.html, sin caché", async () => {
    for (const p of ["/", "/accounts/", "/accounts", "/admin/users/?x=1"]) {
      const res = await getSpa(p);
      expect(res.status, p).toBe(200);
      expect(await res.text(), p).toBe("<p>app</p>");
      expect(res.headers.get("cache-control"), p).toBe("no-cache");
    }
  });

  it("lo de /_app/immutable se guarda en caché un año", async () => {
    const res = await getSpa("/_app/immutable/c3d4.js");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("immutable");
  });

  it("un archivo que no existe sigue siendo 404, y solo GET y HEAD", async () => {
    expect((await getSpa("/_app/immutable/no-existe.js")).status).toBe(404);
    expect((await getSpa("/accounts/", "POST")).status).toBe(404);
  });
});

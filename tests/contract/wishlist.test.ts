import { beforeAll, describe, expect, it } from "vitest";
import { del, get, patch, post } from "./helpers/http";
import { loggedInUser, type LoggedIn } from "./helpers/fixtures";
import { wishlist, wishlistRow } from "./helpers/schemas";

let user: LoggedIn;
beforeAll(async () => {
  user = await loggedInUser({ categories: false, secondaryCurrencies: ["USD"], manualRates: { USD: 20 } });
});

const item = (data: Record<string, unknown> = {}) =>
  post("/api/wishlist", { name: "Audífonos", price: 1500, currency: "MXN", ...data }, { session: user.session });

describe("POST /api/wishlist", () => {
  it("crea un producto (201) y normaliza el link", async () => {
    const res = await item({ url: "  amazon.com.mx/dp/123  ", targetPrice: 1200 });
    expect(res.status).toBe(201);
    const row = wishlistRow.parse(res.body);
    expect(row).toMatchObject({ name: "Audífonos", price: "1500", targetPrice: "1200", previousPrice: null, purchasedAt: null });
    expect(row.url).toMatch(/^https?:\/\/amazon\.com\.mx\/dp\/123/);
  });

  it("link vacío = sin link", async () => {
    const res = await item({ url: "   " });
    expect(res.status).toBe(201);
    expect(res.body.url).toBeNull();
  });

  it("link inválido → 400; moneda no permitida → 400; datos inválidos → 400", async () => {
    const url = await item({ url: "javascript:alert(1)" });
    expect(url.status).toBe(400);
    expect(url.body).toEqual({ error: "El link no es válido" });

    const eur = await item({ currency: "EUR" });
    expect(eur.status).toBe(400);
    expect(eur.body).toEqual({ error: "Agrega EUR a tus monedas en Mi perfil para usarla" });

    for (const data of [{ name: " " }, { price: 0 }, { currency: "PESOS" }]) {
      const res = await item(data);
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "Datos inválidos" });
    }
  });
});

describe("GET /api/wishlist", () => {
  it("productos (nuevos primero) y total pendiente en la moneda principal", async () => {
    const fresh = await loggedInUser({ categories: false, secondaryCurrencies: ["USD"], manualRates: { USD: 20 } });
    const add = (data: Record<string, unknown>) =>
      post("/api/wishlist", { price: 100, currency: "MXN", ...data }, { session: fresh.session });
    await add({ name: "Primero", price: 100 });
    await add({ name: "En dólares", price: 10, currency: "USD", targetPrice: 15 });
    const bought = await add({ name: "Comprado", price: 999 });
    await patch(`/api/wishlist/${bought.body.id}`, { purchased: true }, { session: fresh.session });

    const res = await get("/api/wishlist", { session: fresh.session });
    expect(res.status).toBe(200);
    const list = wishlist.parse(res.body);
    expect(list.items.map((i) => i.name)).toEqual(["Comprado", "En dólares", "Primero"]);
    expect(list.items[0].purchased).toBe(true);
    expect(list.items[0].purchasedAt).not.toBeNull();
    expect(list.items[1].purchasedAt).toBeNull();
    expect(list.summary).toEqual({ pendingCount: 2, total: 300, atTargetCount: 1 });
    expect(list.rates.base).toBe("MXN");
  });
});

describe("PATCH /api/wishlist/:id", () => {
  it("un precio nuevo guarda el anterior; cambiar de moneda lo descarta", async () => {
    const created = await item({ price: 1000 });
    const res = await patch(`/api/wishlist/${created.body.id}`, { price: 900 }, { session: user.session });
    expect(res.status).toBe(200);
    expect(wishlistRow.parse(res.body)).toMatchObject({ price: "900", previousPrice: "1000" });

    const usd = await patch(`/api/wishlist/${created.body.id}`, { price: 50, currency: "USD" }, { session: user.session });
    expect(usd.body).toMatchObject({ price: "50", currency: "USD", previousPrice: null });
  });

  it("marcar y desmarcar como comprado", async () => {
    const created = await item();
    const bought = await patch(`/api/wishlist/${created.body.id}`, { purchased: true }, { session: user.session });
    expect(bought.body.purchasedAt).not.toBeNull();
    const undone = await patch(`/api/wishlist/${created.body.id}`, { purchased: false }, { session: user.session });
    expect(undone.body.purchasedAt).toBeNull();
  });

  it("link inválido → 400; inexistente → 404; datos inválidos → 400", async () => {
    const created = await item();
    const url = await patch(`/api/wishlist/${created.body.id}`, { url: "ftp://x" }, { session: user.session });
    expect(url.status).toBe(400);
    expect(url.body).toEqual({ error: "El link no es válido" });

    const missing = await patch("/api/wishlist/no-existe", { name: "x" }, { session: user.session });
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ error: "No encontrado" });

    const bad = await patch(`/api/wishlist/${created.body.id}`, { price: -1 }, { session: user.session });
    expect(bad.status).toBe(400);
  });
});

describe("DELETE /api/wishlist/:id", () => {
  it("lo borra; ajeno o inexistente → 404", async () => {
    const created = await item();
    const other = await loggedInUser({ categories: false });
    expect((await del(`/api/wishlist/${created.body.id}`, { session: other.session })).status).toBe(404);

    const res = await del(`/api/wishlist/${created.body.id}`, { session: user.session });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect((await del(`/api/wishlist/${created.body.id}`, { session: user.session })).status).toBe(404);
  });
});

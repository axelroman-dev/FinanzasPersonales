import { beforeAll, describe, expect, it } from "vitest";
import { createAccount, expectShape, newSession, subcategory, type Session } from "./helpers";

let s: Session;
let accountId: string;
let expenseCat: string;

beforeAll(async () => {
  s = await newSession({ secondaryCurrencies: ["USD"], manualRates: { USD: 20 } });
  accountId = (await createAccount(s, { balance: 10000 })).id;
  expenseCat = (await subcategory(s.user.id)).id;
});

/** Un día de cobro que no es hoy, para que crear no registre un cobro */
const billingDay = ((new Date().getDate() + 10) % 28) + 1;

function createSub(data: Record<string, unknown> = {}) {
  return s.call("/api/subscriptions", {
    json: { name: "Streaming", amount: 199, billingDay, accountId, categoryId: expenseCat, ...data },
  });
}

describe("suscripciones", () => {
  it("crear y listar", async () => {
    const res = await createSub();
    expect(res.status).toBe(201);
    expectShape(res, "creada");
    expect(res.body.currency).toBe("MXN");
    expect(res.body.frequency).toBe("MONTHLY");

    const list = await s.call("/api/subscriptions");
    expect(list.status).toBe(200);
    expectShape(list, "lista");
  });

  it("anual con su mes", async () => {
    const res = await createSub({ frequency: "YEARLY", billingMonth: 6 });
    expect(res.status).toBe(201);
    expect(res.body.billingMonth).toBe(6);
  });

  it.each([
    ["anual sin mes", { frequency: "YEARLY" }, "Datos inválidos"],
    ["monto negativo", { amount: -1 }, "Datos inválidos"],
    ["moneda que no tiene", { currency: "EUR" }, "Agrega EUR a tus monedas en Mi perfil para usarla"],
  ])("400: %s", async (_name, data, error) => {
    const res = await createSub(data);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error });
  });

  it("400 con una categoría principal", async () => {
    const { parentId } = await subcategory(s.user.id);
    const res = await createSub({ categoryId: parentId });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Elige una subcategoría de gasto" });
  });

  it("404 con la cuenta de otro usuario", async () => {
    const other = await newSession();
    const theirs = await createAccount(other);
    const res = await createSub({ accountId: theirs.id });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Cuenta no encontrada" });
  });

  it("editar", async () => {
    const sub = (await createSub()).body;
    const res = await s.call(`/api/subscriptions/${sub.id}`, {
      method: "PATCH",
      json: { name: "Música", amount: 99, isActive: false },
    });
    expect(res.status).toBe(200);
    expectShape(res);
    expect(res.body.name).toBe("Música");
    expect(res.body.isActive).toBe(false);
  });

  it("editar: 400 al pasar a anual sin mes, 404 con la de otro usuario", async () => {
    const sub = (await createSub()).body;
    const res = await s.call(`/api/subscriptions/${sub.id}`, {
      method: "PATCH",
      json: { frequency: "YEARLY" },
    });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Elige el mes de cobro" });

    const other = await newSession();
    const notFound = await other.call(`/api/subscriptions/${sub.id}`, {
      method: "PATCH",
      json: { name: "x" },
    });
    expect(notFound.status).toBe(404);
  });

  it("borrar", async () => {
    const sub = (await createSub()).body;
    const res = await s.call(`/api/subscriptions/${sub.id}`, { method: "DELETE" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    const again = await s.call(`/api/subscriptions/${sub.id}`, { method: "DELETE" });
    expect(again.status).toBe(404);
  });
});

describe("lista de deseos", () => {
  function createItem(data: Record<string, unknown> = {}) {
    return s.call("/api/wishlist", {
      json: { name: "Audífonos", price: 1500, currency: "MXN", url: "tienda.example/a", ...data },
    });
  }

  it("crear y listar", async () => {
    const res = await createItem({ targetPrice: 1200 });
    expect(res.status).toBe(201);
    expectShape(res, "creado");
    expect(res.body.url).toBe("https://tienda.example/a");

    const list = await s.call("/api/wishlist");
    expect(list.status).toBe(200);
    expectShape(list, "lista");
  });

  it("400 con un link inválido, una moneda que no tiene o datos inválidos", async () => {
    expect((await createItem({ url: "javascript:alert(1)" })).body).toEqual({
      error: "El link no es válido",
    });
    expect((await createItem({ currency: "EUR" })).body).toEqual({
      error: "Agrega EUR a tus monedas en Mi perfil para usarla",
    });
    const bad = await createItem({ price: 0 });
    expect(bad.status).toBe(400);
    expect(bad.body).toEqual({ error: "Datos inválidos" });
  });

  it("un precio nuevo guarda el anterior", async () => {
    const item = (await createItem()).body;
    const res = await s.call(`/api/wishlist/${item.id}`, { method: "PATCH", json: { price: 1300 } });
    expect(res.status).toBe(200);
    expectShape(res);
    expect(Number(res.body.previousPrice)).toBe(1500);
  });

  it("marcar como comprado", async () => {
    const item = (await createItem()).body;
    const res = await s.call(`/api/wishlist/${item.id}`, { method: "PATCH", json: { purchased: true } });
    expect(res.status).toBe(200);
    expect(res.body.purchasedAt).not.toBeNull();
  });

  it("borrar, y 404 con el de otro usuario", async () => {
    const item = (await createItem()).body;
    const other = await newSession();
    expect((await other.call(`/api/wishlist/${item.id}`, { method: "DELETE" })).status).toBe(404);
    expect((await other.call(`/api/wishlist/${item.id}`, { method: "PATCH", json: { name: "x" } })).status).toBe(404);
    const res = await s.call(`/api/wishlist/${item.id}`, { method: "DELETE" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});

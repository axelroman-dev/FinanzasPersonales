import { beforeAll, describe, expect, it } from "vitest";
import { createAccount, expectShape, newSession, subcategory, today, type Session } from "./helpers";

let s: Session;

beforeAll(async () => {
  s = await newSession({ secondaryCurrencies: ["USD"], manualRates: { USD: 20 } });
  const acc = await createAccount(s, { balance: 5000 });
  await createAccount(s, { type: "CREDIT", balance: 800, creditLimit: 10000, cutoffDay: 1, paymentDay: 20 });
  await createAccount(s, { currency: "USD", balance: 100 });
  const { id: categoryId } = await subcategory(s.user.id);
  await s.call("/api/transactions", {
    json: { type: "EXPENSE", amount: 120, date: today(), description: "Súper", accountId: acc.id, categoryId },
  });
});

describe("GET /api/dashboard", () => {
  it("balance, flujo del mes y próximos eventos", async () => {
    const res = await s.call("/api/dashboard");
    expect(res.status).toBe(200);
    expectShape(res);
  });
});

describe("GET /api/reports", () => {
  it("reporte entre dos fechas", async () => {
    const res = await s.call("/api/reports?from=2000-01-01&to=2100-12-31");
    expect(res.status).toBe(200);
    expectShape(res);
  });

  it.each(["", "?from=2024-01-01", "?from=hoy&to=2024-01-31"])("400 con fechas inválidas: %s", async (q) => {
    const res = await s.call(`/api/reports${q}`);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Fechas inválidas" });
  });
});

describe("GET /api/rates", () => {
  it("tipos de cambio a la moneda principal", async () => {
    const res = await s.call("/api/rates");
    expect(res.status).toBe(200);
    expectShape(res);
  });
});

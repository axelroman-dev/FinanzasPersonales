import { describe, expect, it } from "vitest";
import { get, patch, post } from "./helpers/http";
import { createAccount, createTransaction, loggedInUser, prisma, subcategory, today } from "./helpers/fixtures";
import { dashboard, ratesSnapshot, report } from "./helpers/schemas";

describe("GET /api/dashboard", () => {
  it("balance, eventos de tarjetas, flujo del mes y tasas", async () => {
    const user = await loggedInUser();
    const debit = await createAccount(user.session, { name: "Débito", balance: 5000 });
    await createAccount(user.session, { name: "Tarjeta", type: "CREDIT", balance: 1000, creditLimit: 10000, cutoffDay: 5, paymentDay: 25 });
    await createTransaction(user.session, { accountId: debit, amount: 200, categoryId: await subcategory(user.session, "EXPENSE") });

    const res = await get("/api/dashboard", { session: user.session });
    expect(res.status).toBe(200);
    const body = dashboard.parse(res.body);
    expect(body.balance).toMatchObject({ cashAvailable: 4800, creditUsed: 1000, creditUsagePercent: 10 });
    expect(body.events.map((e) => e.type).sort()).toEqual(["cutoff", "payment"]);
    expect(body.events[0]).toMatchObject({ accountName: "Tarjeta", balance: 1000, currency: "MXN" });
    expect(body.flow.length).toBeGreaterThan(0);
    expect(body.flow.at(-1)!.expenseCum).toBe(200);
    expect(body.unrecorded).toEqual({ net: 0, count: 0 });
    expect(body.rates).toMatchObject({ base: "MXN", missing: [] });
  });

  it("una tarjeta que vence hoy aparece con cero días", async () => {
    const user = await loggedInUser({ categories: false });
    await createAccount(user.session, { type: "CREDIT", balance: 100, paymentDay: new Date().getDate() });
    const body = dashboard.parse((await get("/api/dashboard", { session: user.session })).body);
    expect(body.events).toEqual([expect.objectContaining({ type: "payment", daysUntil: 0 })]);
  });

  it("un usuario sin datos recibe todo en cero", async () => {
    const user = await loggedInUser({ categories: false });
    const res = await get("/api/dashboard", { session: user.session });
    expect(res.status).toBe(200);
    const body = dashboard.parse(res.body);
    expect(body.balance.realBalance).toBe(0);
    expect(body.events).toEqual([]);
  });
});

describe("GET /api/dashboard: comparación y tipos de cuenta", () => {
  it("suma los mismos días del mes anterior, sin ajustes ni mensualidades", async () => {
    const user = await loggedInUser();
    const accountId = await createAccount(user.session, { balance: 5000 });
    const now = new Date();
    // El día 1 siempre entra; el último de hace dos meses, nunca
    const date = new Date(now.getFullYear(), now.getMonth() - 1, 1, 12);
    const before = new Date(now.getFullYear(), now.getMonth() - 1, 0, 12);
    const base = { userId: user.id, accountId, description: "x" };
    const parent = await prisma.transaction.create({ data: { ...base, type: "EXPENSE", amount: 300, date } });
    await prisma.transaction.createMany({
      data: [
        { ...base, type: "INCOME", amount: 1000, date },
        { ...base, type: "EXPENSE", amount: 70, date: before },
        { ...base, type: "EXPENSE", amount: 100, date, isMsi: true, msiParentId: parent.id },
      ],
    });
    const body = dashboard.parse((await get("/api/dashboard", { session: user.session })).body);
    expect(body.previous).toEqual({ income: 1000, expense: 300 });
    expect(body.period).toEqual({ year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() });
  });

  it("solo los tipos con cuentas, con su número y sus otras monedas", async () => {
    const user = await loggedInUser({ categories: false, secondaryCurrencies: ["USD"], manualRates: { USD: 20 } });
    await createAccount(user.session, { type: "SAVINGS", balance: 100 });
    await createAccount(user.session, { type: "SAVINGS", balance: 10, currency: "USD" });
    const body = dashboard.parse((await get("/api/dashboard", { session: user.session })).body);
    expect(body.balance.accountTypes).toEqual([{ type: "SAVINGS", count: 2, archived: 0, subtotal: 300, currencies: ["USD"] }]);
  });

  it("efectivo e inversión cuentan en el balance; sirven para pagar una tarjeta", async () => {
    const user = await loggedInUser({ categories: false });
    const cash = await createAccount(user.session, { type: "CASH", balance: 500 });
    await createAccount(user.session, { type: "INVESTMENT", balance: 1000 });
    const card = await createAccount(user.session, { type: "CREDIT", balance: 200 });
    await createTransaction(user.session, { type: "TRANSFER", accountId: cash, transferAccountId: card, amount: 50 });
    const body = dashboard.parse((await get("/api/dashboard", { session: user.session })).body);
    expect(body.balance).toMatchObject({ cashAvailable: 1450, creditUsed: 150, realBalance: 1300 });
    expect(body.balance.accountTypes.map((t) => t.type)).toEqual(["CASH", "INVESTMENT", "CREDIT"]);
  });
});

describe("compras a MSI", () => {
  it("cuentan una sola vez en el balance, el flujo, los reportes y las categorías", async () => {
    const user = await loggedInUser();
    await createAccount(user.session, { name: "Débito", balance: 5000 });
    const card = await createAccount(user.session, { name: "Tarjeta", type: "CREDIT", balance: 0, creditLimit: 10000 });
    const categoryId = await subcategory(user.session, "EXPENSE");
    const purchase = await post(
      "/api/transactions",
      { type: "EXPENSE", amount: 1200, date: today(), description: "Laptop", accountId: card, categoryId, isMsi: true, msiInstallments: 3 },
      { session: user.session }
    );
    expect(purchase.status).toBe(201);

    const { balance, flow } = dashboard.parse((await get("/api/dashboard", { session: user.session })).body);
    // La compra completa está en la deuda: la mensualidad solo se informa
    expect(balance).toMatchObject({ creditUsed: 1200, msiMonthlyTotal: 400, realBalance: 3800 });
    expect(flow.at(-1)!.expenseCum).toBe(1200);

    // El periodo abarca también las mensualidades de los meses siguientes
    const res = await get(`/api/reports?from=${today(-1)}&to=${today(90)}`, { session: user.session });
    expect(report.parse(res.body).expenses[0]).toMatchObject({ total: 1200, count: 1 });

    const month = await get("/api/categories/month-totals", { session: user.session });
    const stat = month.body.bySubcategory.find((s: { subcategoryId: string }) => s.subcategoryId === categoryId);
    expect(stat).toMatchObject({ total: 1200, count: 1 });
  });
});

describe("GET /api/reports", () => {
  it("totales por categoría entre dos fechas", async () => {
    const user = await loggedInUser();
    const accountId = await createAccount(user.session, { balance: 0 });
    const expense = await subcategory(user.session, "EXPENSE");
    const income = await subcategory(user.session, "INCOME");
    await createTransaction(user.session, { accountId, amount: 300, categoryId: expense, date: "2026-05-10" });
    await createTransaction(user.session, { accountId, amount: 100, categoryId: expense, date: "2026-05-20" });
    await createTransaction(user.session, { accountId, type: "INCOME", amount: 1000, categoryId: income, date: "2026-05-15" });
    await createTransaction(user.session, { accountId, amount: 999, categoryId: expense, date: "2026-07-01" });
    // Un ajuste de cuenta cuenta como «sin registrar»
    await patch(`/api/accounts/${accountId}`, { balance: -50 }, { session: user.session });

    const res = await get("/api/reports?from=2026-05-01&to=2026-05-31", { session: user.session });
    expect(res.status).toBe(200);
    const body = report.parse(res.body);
    expect(body.expenses).toHaveLength(1);
    expect(body.expenses[0]).toMatchObject({ total: 400, count: 2, percent: 100 });
    expect(body.expenses[0].children[0]).toMatchObject({ categoryId: expense, total: 400 });
    expect(body.incomes[0]).toMatchObject({ total: 1000, count: 1 });
    expect(body.unrecorded).toEqual({ net: 0, count: 0 });

    const now = await get(`/api/reports?from=${today(-1)}&to=${today(1)}`, { session: user.session });
    expect(report.parse(now.body).unrecorded.count).toBe(1);
  });

  it("sin fechas o mal formadas → 400", async () => {
    const user = await loggedInUser({ categories: false });
    for (const query of ["", "?from=2026-01-01", "?from=2026-01-01&to=mañana"]) {
      const res = await get(`/api/reports${query}`, { session: user.session });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "Fechas inválidas" });
    }
  });
});

describe("GET /api/rates", () => {
  it("las tasas para convertir a la moneda principal", async () => {
    const user = await loggedInUser({ categories: false, secondaryCurrencies: ["USD", "EUR"], manualRates: { USD: 18, EUR: 20 } });
    const res = await get("/api/rates", { session: user.session });
    expect(res.status).toBe(200);
    const body = ratesSnapshot.parse(res.body);
    expect(body.base).toBe("MXN");
    expect(body.provider).toBeTypeOf("string");
    const byQuote = Object.fromEntries(body.rates.map((r) => [r.quote, r.rate]));
    // 1 MXN = 1/18 USD
    expect(byQuote.USD).toBeCloseTo(1 / 18);
    expect(byQuote.EUR).toBeCloseTo(1 / 20);
  });

  it("solo con la principal: sin tasas", async () => {
    const user = await loggedInUser({ categories: false });
    const res = await get("/api/rates", { session: user.session });
    expect(ratesSnapshot.parse(res.body).rates).toEqual([]);
  });
});

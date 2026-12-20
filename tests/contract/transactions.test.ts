import { beforeAll, describe, expect, it } from "vitest";
import { del, get, patch, post } from "./helpers/http";
import {
  accountBalance,
  createAccount,
  createTransaction,
  loggedInUser,
  prisma,
  subcategory,
  today,
  type LoggedIn,
} from "./helpers/fixtures";
import { formOptions, transactionDTO, transactionPage, transactionRow } from "./helpers/schemas";

let user: LoggedIn;
let expenseCat: string;
let incomeCat: string;
beforeAll(async () => {
  // Tipo de cambio manual: 1 USD = 20 MXN, sin depender de la red
  user = await loggedInUser({ secondaryCurrencies: ["USD"], manualRates: { USD: 20 } });
  expenseCat = await subcategory(user.session, "EXPENSE");
  incomeCat = await subcategory(user.session, "INCOME");
});

describe("POST /api/transactions", () => {
  it("gasto e ingreso (201) mueven el balance de la cuenta", async () => {
    const accountId = await createAccount(user.session, { balance: 1000 });

    const expense = await post(
      "/api/transactions",
      { type: "EXPENSE", amount: 250.75, date: today(), description: "Súper", categoryId: expenseCat, accountId },
      { session: user.session }
    );
    expect(expense.status).toBe(201);
    expect(transactionRow.parse(expense.body)).toMatchObject({
      type: "EXPENSE",
      amount: "250.75",
      description: "Súper",
      categoryId: expenseCat,
      accountId,
      isMsi: false,
      originalAmount: null,
    });
    expect(await accountBalance(accountId)).toBe(749.25);

    await createTransaction(user.session, { type: "INCOME", amount: 100, categoryId: incomeCat, accountId });
    expect(await accountBalance(accountId)).toBe(849.25);
  });

  it("una fecha YYYY-MM-DD es la medianoche local del servidor", async () => {
    const accountId = await createAccount(user.session);
    const res = await post(
      "/api/transactions",
      { type: "EXPENSE", amount: 1, date: "2026-03-15", description: "Fecha", accountId },
      { session: user.session }
    );
    const date = new Date(res.body.date);
    expect([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()]).toEqual([2026, 2, 15, 0]);
  });

  it("transferencia: sale de una cuenta y entra a la otra", async () => {
    const from = await createAccount(user.session, { balance: 500 });
    const to = await createAccount(user.session, { balance: 0, type: "SAVINGS" });
    const id = await createTransaction(user.session, { type: "TRANSFER", amount: 200, accountId: from, transferAccountId: to });
    expect(id).toBeTypeOf("string");
    expect(await accountBalance(from)).toBe(300);
    expect(await accountBalance(to)).toBe(200);
  });

  it("pago de tarjeta: baja la deuda y lleva la categoría interna", async () => {
    const debit = await createAccount(user.session, { balance: 1000 });
    const card = await createAccount(user.session, { type: "CREDIT", balance: 600, creditLimit: 10000 });
    await createTransaction(user.session, { type: "TRANSFER", amount: 400, accountId: debit, transferAccountId: card });
    expect(await accountBalance(debit)).toBe(600);
    expect(await accountBalance(card)).toBe(200);

    const list = await get(`/api/transactions?accountId=${card}&type=CARD_PAYMENT`, { session: user.session });
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0]).toMatchObject({ isCardPayment: true, isAdjustment: false, type: "TRANSFER" });
    expect(list.body[0].categoryId).not.toBeNull();
  });

  it("errores de transferencia", async () => {
    const a = await createAccount(user.session);
    const usd = await createAccount(user.session, { currency: "USD" });
    const cases: [Record<string, unknown>, number, string][] = [
      [{ accountId: a }, 400, "Cuenta destino requerida"],
      [{ accountId: a, transferAccountId: a }, 400, "Las cuentas deben ser distintas"],
      [{ accountId: a, transferAccountId: "no-existe" }, 404, "Cuenta destino no encontrada"],
      [{ accountId: a, transferAccountId: usd }, 400, "No se puede transferir entre cuentas en MXN y USD"],
    ];
    for (const [data, status, error] of cases) {
      const res = await post(
        "/api/transactions",
        { type: "TRANSFER", amount: 1, date: today(), description: "T", ...data },
        { session: user.session }
      );
      expect(res.status).toBe(status);
      expect(res.body).toEqual({ error });
    }
  });

  it("errores de cuenta, categoría y suscripción", async () => {
    const accountId = await createAccount(user.session);
    const tree = await get("/api/categories", { session: user.session });
    const root = tree.body.find((c: { kind: string }) => c.kind === "EXPENSE");
    const cases: [Record<string, unknown>, number, string][] = [
      [{ accountId: "no-existe" }, 404, "Cuenta no encontrada"],
      [{ accountId, categoryId: "no-existe" }, 404, "Categoría no encontrada"],
      [{ accountId, categoryId: root.id }, 400, "Elige una subcategoría"],
      [{ accountId, subscriptionId: "no-existe" }, 404, "Suscripción no encontrada"],
    ];
    for (const [data, status, error] of cases) {
      const res = await post(
        "/api/transactions",
        { type: "EXPENSE", amount: 1, date: today(), description: "x", ...data },
        { session: user.session }
      );
      expect(res.status).toBe(status);
      expect(res.body).toEqual({ error });
    }
  });

  it("cuenta, cuenta destino o categoría de otro usuario → 404", async () => {
    const other = await loggedInUser();
    const theirAccount = await createAccount(other.session);
    const theirCategory = await subcategory(other.session, "EXPENSE");
    const mine = await createAccount(user.session, { balance: 100 });
    const cases: [Record<string, unknown>, string][] = [
      [{ accountId: theirAccount, categoryId: expenseCat }, "Cuenta no encontrada"],
      [{ type: "TRANSFER", accountId: mine, transferAccountId: theirAccount }, "Cuenta destino no encontrada"],
      [{ accountId: mine, categoryId: theirCategory }, "Categoría no encontrada"],
    ];
    for (const [data, error] of cases) {
      const res = await post(
        "/api/transactions",
        { type: "EXPENSE", amount: 1, date: today(), description: "x", ...data },
        { session: user.session }
      );
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error });
    }
    // Ninguna cuenta se movió
    expect(await accountBalance(mine)).toBe(100);
    expect(await accountBalance(theirAccount)).toBe(0);
  });

  it("datos inválidos → 400 con details", async () => {
    const accountId = await createAccount(user.session);
    for (const body of [
      { type: "EXPENSE", amount: -1, date: today(), description: "x", accountId },
      { type: "EXPENSE", amount: 1, date: today(), description: "", accountId },
      { type: "OTRO", amount: 1, date: today(), description: "x", accountId },
      { type: "EXPENSE", amount: 1, description: "x", accountId },
    ]) {
      const res = await post("/api/transactions", body, { session: user.session });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("Datos inválidos");
      expect(res.body.details).toBeTypeOf("object");
    }
  });

  it("monto en otra moneda: se convierte y guarda el original", async () => {
    const accountId = await createAccount(user.session, { balance: 1000 });
    const res = await post(
      "/api/transactions",
      { type: "EXPENSE", amount: 10, currency: "USD", date: today(), description: "Compra en USD", accountId },
      { session: user.session }
    );
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ amount: "200", originalAmount: "10", originalCurrency: "USD", exchangeRate: "20" });
    expect(await accountBalance(accountId)).toBe(800);

    // Con lo que de verdad se cobró
    const charged = await post(
      "/api/transactions",
      { type: "EXPENSE", amount: 10, currency: "USD", accountAmount: 205.5, date: today(), description: "Cobro real", accountId },
      { session: user.session }
    );
    expect(charged.body).toMatchObject({ amount: "205.5", originalAmount: "10", exchangeRate: "20.55" });

    const eur = await post(
      "/api/transactions",
      { type: "EXPENSE", amount: 10, currency: "EUR", date: today(), description: "x", accountId },
      { session: user.session }
    );
    expect(eur.status).toBe(400);
    expect(eur.body).toEqual({ error: "Agrega EUR a tus monedas en Mi perfil para usarla" });
  });

  it("MSI: crea el padre y las mensualidades; solo en tarjetas", async () => {
    const card = await createAccount(user.session, { type: "CREDIT", balance: 0, creditLimit: 50000 });
    const res = await post(
      "/api/transactions",
      { type: "EXPENSE", amount: 1200, date: today(), description: "Laptop", accountId: card, isMsi: true, msiInstallments: 3, categoryId: expenseCat },
      { session: user.session }
    );
    expect(res.status).toBe(201);
    expect(transactionRow.parse(res.body.parent)).toMatchObject({
      isMsi: true,
      msiInstallments: 3,
      msiTotalAmount: "1200",
      msiParentId: null,
      description: "Laptop (MSI 3x)",
    });
    const children = transactionRow.array().parse(res.body.children);
    expect(children).toHaveLength(3);
    expect(children.every((c) => c.msiParentId === res.body.parent.id)).toBe(true);
    expect(children.reduce((s, c) => s + Number(c.amount), 0)).toBeCloseTo(1200);
    expect(await accountBalance(card)).toBe(1200);

    const debit = await createAccount(user.session);
    const bad = await post(
      "/api/transactions",
      { type: "EXPENSE", amount: 100, date: today(), description: "x", accountId: debit, isMsi: true, msiInstallments: 3 },
      { session: user.session }
    );
    expect(bad.status).toBe(400);
    expect(bad.body).toEqual({ error: "MSI solo aplica a gastos en tarjetas de crédito" });

    const foreign = await post(
      "/api/transactions",
      { type: "EXPENSE", amount: 100, currency: "USD", date: today(), description: "x", accountId: card, isMsi: true, msiInstallments: 3 },
      { session: user.session }
    );
    expect(foreign.status).toBe(400);
    expect(foreign.body).toEqual({ error: "El monto debe ir en MXN, la moneda de la cuenta" });
  });
});

describe("GET /api/transactions", () => {
  it("lista con la forma de la tabla, más recientes primero", async () => {
    const fresh = await loggedInUser();
    const cat = await subcategory(fresh.session, "EXPENSE");
    const accountId = await createAccount(fresh.session, { name: "Principal", balance: 0 });
    await createTransaction(fresh.session, { accountId, categoryId: cat, date: today(-2), description: "Antiguo" });
    await createTransaction(fresh.session, { accountId, categoryId: cat, date: today(), description: "Reciente" });

    const res = await get("/api/transactions", { session: fresh.session });
    expect(res.status).toBe(200);
    const rows = transactionDTO.array().parse(res.body);
    expect(rows.map((r) => r.description)).toEqual(["Reciente", "Antiguo"]);
    expect(rows[0]).toMatchObject({
      amount: 100,
      currency: "MXN",
      accountName: "Principal",
      categoryId: cat,
      isAdjustment: false,
      attachmentCount: 0,
      original: null,
    });
    expect(rows[0].categoryName).toContain(" › ");
  });

  it("filtros: fechas, tipo, cuenta, categoría y MSI", async () => {
    const fresh = await loggedInUser();
    const cat = await subcategory(fresh.session, "EXPENSE");
    const a = await createAccount(fresh.session, { balance: 0 });
    const b = await createAccount(fresh.session, { balance: 0 });
    await createTransaction(fresh.session, { accountId: a, date: "2026-01-10", description: "enero" });
    await createTransaction(fresh.session, { accountId: a, date: "2026-01-31", description: "fin de enero" });
    await createTransaction(fresh.session, { accountId: b, date: "2026-02-10", type: "INCOME", description: "febrero" });
    await createTransaction(fresh.session, { accountId: a, date: "2026-02-20", categoryId: cat, description: "con categoría" });

    const q = async (query: string) =>
      (await get(`/api/transactions?${query}`, { session: fresh.session })).body.map((t: { description: string }) => t.description).sort();

    expect(await q("from=2026-02-01&to=2026-02-28")).toEqual(["con categoría", "febrero"]);
    // Los días son locales (como se guardan): el último y el primero cuentan
    // completos, también con el servidor en una zona detrás de UTC (en CI,
    // TZ=America/Mexico_City)
    expect(await q("to=2026-01-31")).toEqual(["enero", "fin de enero"]);
    expect(await q("from=2026-01-31&to=2026-01-31")).toEqual(["fin de enero"]);
    expect(await q("type=INCOME")).toEqual(["febrero"]);
    expect(await q(`accountId=${b}`)).toEqual(["febrero"]);
    expect(await q(`categoryId=${cat}`)).toEqual(["con categoría"]);
    expect(await q("msi=true")).toEqual([]);
    expect((await q("msi=false")).length).toBe(4);
  });

  it("un filtro mal formado → 400", async () => {
    for (const query of ["from=ayer", "to=2026-13-45", "type=OTRO"]) {
      const res = await get(`/api/transactions?${query}`, { session: user.session });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "Filtros inválidos" });
    }
  });
});

describe("GET /api/transactions/page", () => {
  const page = async (options: Parameters<typeof get>[1], query: string) => {
    const res = await get(`/api/transactions/page?${query}`, options);
    expect(res.status).toBe(200);
    return transactionPage.parse(res.body);
  };

  it("por días completos, con los totales de todo el filtro en la primera", async () => {
    const fresh = await loggedInUser({ categories: false });
    const accountId = await createAccount(fresh.session, { balance: 0 });
    await prisma.transaction.createMany({
      data: [10, 9, 8].flatMap((day) =>
        Array.from({ length: 30 }, (_, i) => ({
          userId: fresh.id, accountId, type: "EXPENSE" as const, amount: 1, description: `${day}-${i}`, date: new Date(2026, 2, day, 12),
        }))
      ),
    });
    const first = await page({ session: fresh.session }, "");
    // Caben 50: el día del último entra completo
    expect(first.items).toHaveLength(60);
    expect(first.nextBefore).toBe("2026-03-09");
    expect(first.totals).toMatchObject({ count: 90, income: 0, expense: 90 });
    const second = await page({ session: fresh.session }, `before=${first.nextBefore}`);
    expect(second.items).toHaveLength(30);
    expect(second).toMatchObject({ nextBefore: null, totals: null });
    expect(new Set([...first.items, ...second.items].map((t) => t.id)).size).toBe(90);
  });

  it("busca sin acentos; los totales convierten y cuentan una vez los MSI", async () => {
    const fresh = await loggedInUser({ secondaryCurrencies: ["USD"], manualRates: { USD: 20 } });
    const accountId = await createAccount(fresh.session, { balance: 500 });
    const usd = await createAccount(fresh.session, { balance: 0, currency: "USD" });
    const card = await createAccount(fresh.session, { type: "CREDIT", balance: 0 });
    await createTransaction(fresh.session, { accountId, type: "INCOME", amount: 1000, description: "Nómina quincena" });
    await createTransaction(fresh.session, { accountId: usd, amount: 2, description: "Libro" });
    await post(
      "/api/transactions",
      { type: "EXPENSE", amount: 300, date: today(), description: "Silla", accountId: card, isMsi: true, msiInstallments: 3 },
      { session: fresh.session }
    );
    const all = await page({ session: fresh.session }, "");
    // Nómina, libro, la compra con sus 3 mensualidades y el balance inicial
    expect(all.totals).toMatchObject({ count: 7, income: 1000, expense: 340 });
    const found = await page({ session: fresh.session }, "q=QUINCENA+nomina");
    expect(found.items.map((t) => t.description)).toEqual(["Nómina quincena"]);
    expect(found.totals).toMatchObject({ count: 1, income: 1000, expense: 0 });
    expect((await page({ session: fresh.session }, `accountId=${card}`)).totals).toMatchObject({ count: 4, expense: 300 });
  });

  it("una fecha mal formada → 400", async () => {
    for (const query of ["before=ayer", "from=ayer"]) {
      const res = await get(`/api/transactions/page?${query}`, { session: user.session });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "Filtros inválidos" });
    }
  });
});

describe("PATCH /api/transactions/:id", () => {
  it("edita monto y cuenta, y corrige los balances", async () => {
    const a = await createAccount(user.session, { balance: 1000 });
    const b = await createAccount(user.session, { balance: 1000 });
    const id = await createTransaction(user.session, { accountId: a, amount: 100 });

    const res = await patch(`/api/transactions/${id}`, { amount: 300, accountId: b, description: "Editado" }, { session: user.session });
    expect(res.status).toBe(200);
    expect(transactionRow.parse(res.body)).toMatchObject({ amount: "300", accountId: b, description: "Editado" });
    expect(await accountBalance(a)).toBe(1000);
    expect(await accountBalance(b)).toBe(700);
  });

  it("cambiar de gasto a ingreso invierte el efecto", async () => {
    const a = await createAccount(user.session, { balance: 1000 });
    const id = await createTransaction(user.session, { accountId: a, amount: 100 });
    await patch(`/api/transactions/${id}`, { type: "INCOME" }, { session: user.session });
    expect(await accountBalance(a)).toBe(1100);
  });

  it("un pago de tarjeta solo cambia monto y fecha", async () => {
    const debit = await createAccount(user.session, { balance: 1000 });
    const card = await createAccount(user.session, { type: "CREDIT", balance: 500 });
    const id = await createTransaction(user.session, { type: "TRANSFER", amount: 100, accountId: debit, transferAccountId: card, description: "Pago" });
    const res = await patch(`/api/transactions/${id}`, { amount: 150, description: "Cambiada" }, { session: user.session });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ amount: "150", description: "Pago" });
    expect(await accountBalance(card)).toBe(350);
  });

  it("MSI no se edita (400); inexistente → 404; datos inválidos → 400", async () => {
    const card = await createAccount(user.session, { type: "CREDIT", balance: 0 });
    const msi = await post(
      "/api/transactions",
      { type: "EXPENSE", amount: 300, date: today(), description: "MSI", accountId: card, isMsi: true, msiInstallments: 3 },
      { session: user.session }
    );
    const res = await patch(`/api/transactions/${msi.body.parent.id}`, { amount: 1 }, { session: user.session });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Las transacciones MSI no se pueden editar. Elimínalas y crea nuevas." });

    const missing = await patch("/api/transactions/no-existe", { amount: 1 }, { session: user.session });
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ error: "No encontrado" });

    const a = await createAccount(user.session);
    const id = await createTransaction(user.session, { accountId: a });
    const bad = await patch(`/api/transactions/${id}`, { amount: -5 }, { session: user.session });
    expect(bad.status).toBe(400);
    expect(bad.body).toEqual({ error: "Datos inválidos" });
  });
});

describe("DELETE /api/transactions/:id", () => {
  it("revierte el balance", async () => {
    const a = await createAccount(user.session, { balance: 1000 });
    const id = await createTransaction(user.session, { accountId: a, amount: 100 });
    const res = await del(`/api/transactions/${id}`, { session: user.session });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(await accountBalance(a)).toBe(1000);
  });

  it("el padre MSI borra sus mensualidades y revierte la deuda", async () => {
    const card = await createAccount(user.session, { type: "CREDIT", balance: 0 });
    const msi = await post(
      "/api/transactions",
      { type: "EXPENSE", amount: 600, date: today(), description: "MSI", accountId: card, isMsi: true, msiInstallments: 3 },
      { session: user.session }
    );
    await del(`/api/transactions/${msi.body.parent.id}`, { session: user.session });
    expect(await accountBalance(card)).toBe(0);
    const left = await get(`/api/transactions?accountId=${card}`, { session: user.session });
    expect(left.body).toEqual([]);
  });

  it("inexistente → 404", async () => {
    const res = await del("/api/transactions/no-existe", { session: user.session });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "No encontrado" });
  });
});

describe("GET /api/transactions/form-options", () => {
  it("cuentas por nombre, tarjetas, categorías, monedas y tasas", async () => {
    const fresh = await loggedInUser({ secondaryCurrencies: ["USD"], manualRates: { USD: 17.5 } });
    await createAccount(fresh.session, { name: "Zeta" });
    await createAccount(fresh.session, { name: "Alfa", type: "CREDIT", creditLimit: 1000 });
    await createTransaction(fresh.session, {
      accountId: (await get("/api/accounts", { session: fresh.session })).body[0].id,
      description: "Café",
    });

    const res = await get("/api/transactions/form-options", { session: fresh.session });
    expect(res.status).toBe(200);
    const options = formOptions.parse(res.body);
    expect(options.accounts.map((a) => a.name)).toEqual(["Alfa", "Zeta"]);
    expect(options.creditAccounts).toEqual([{ id: expect.any(String), name: "Alfa", creditLimit: 1000 }]);
    expect(options.categories.length).toBeGreaterThan(0);
    expect(options.attachmentsEnabled).toBe(true);
    expect(options.descriptions).toContain("Café");
    expect(options.currencies).toEqual(["MXN", "USD"]);
    expect(options.rates).toEqual({ MXN: 1, USD: 17.5 });
  });
});

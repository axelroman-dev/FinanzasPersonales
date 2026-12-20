import { beforeAll, describe, expect, it } from "vitest";
import { del, get, patch, post } from "./helpers/http";
import {
  accountBalance,
  createAccount,
  createTransaction,
  loggedInUser,
  prisma,
  type LoggedIn,
} from "./helpers/fixtures";
import { accountDTO, accountRow, accountUsage, formOptions, transactionDTO } from "./helpers/schemas";

let user: LoggedIn;
beforeAll(async () => {
  user = await loggedInUser({ secondaryCurrencies: ["USD"], manualRates: { USD: 18 } });
});

describe("POST /api/accounts", () => {
  it("crea la cuenta (201); el balance entra como movimiento de «Balance inicial»", async () => {
    const res = await post(
      "/api/accounts",
      { name: "Nómina", type: "DEBIT", balance: 1500.5 },
      { session: user.session }
    );
    expect(res.status).toBe(201);
    const account = accountRow.parse(res.body);
    expect(account).toMatchObject({
      name: "Nómina",
      type: "DEBIT",
      balance: "1500.5",
      currency: "MXN",
      includeInBalance: true,
      creditLimit: null,
    });

    const txs = await get(`/api/transactions?accountId=${account.id}`, { session: user.session });
    const rows = transactionDTO.array().parse(txs.body);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ amount: 1500.5, type: "INCOME", isInitialBalance: true, isAdjustment: true });
  });

  it("con balance 0 no crea movimiento", async () => {
    const id = await createAccount(user.session, { balance: 0 });
    expect(await prisma.transaction.count({ where: { accountId: id } })).toBe(0);
  });

  it("crédito guarda límite y días; los demás tipos los ignoran", async () => {
    const credit = await post(
      "/api/accounts",
      { name: "Tarjeta", type: "CREDIT", balance: 0, creditLimit: 20000, cutoffDay: 5, paymentDay: 25 },
      { session: user.session }
    );
    expect(credit.status).toBe(201);
    expect(credit.body).toMatchObject({ creditLimit: "20000", cutoffDay: 5, paymentDay: 25 });

    const debit = await post(
      "/api/accounts",
      { name: "Débito", type: "DEBIT", balance: 0, creditLimit: 1, cutoffDay: 5 },
      { session: user.session }
    );
    expect(debit.body).toMatchObject({ creditLimit: null, cutoffDay: null, paymentDay: null });
  });

  it("los vales no cuentan en el balance", async () => {
    const res = await post(
      "/api/accounts",
      { name: "Vales", type: "VOUCHER", balance: 0, includeInBalance: true },
      { session: user.session }
    );
    expect(res.body.includeInBalance).toBe(false);
  });

  it("en una moneda secundaria (201); en una que no tiene → 400", async () => {
    const usd = await post("/api/accounts", { name: "Dólares", type: "SAVINGS", balance: 0, currency: "USD" }, { session: user.session });
    expect(usd.status).toBe(201);
    expect(usd.body.currency).toBe("USD");

    const eur = await post("/api/accounts", { name: "Euros", type: "SAVINGS", balance: 0, currency: "EUR" }, { session: user.session });
    expect(eur.status).toBe(400);
    expect(eur.body).toEqual({ error: "Agrega EUR a tus monedas en Mi perfil para usarla" });
  });

  it("datos inválidos → 400 con details", async () => {
    for (const body of [
      { name: "", type: "DEBIT", balance: 0 },
      { name: "x", type: "OTRA", balance: 0 },
      { name: "x", type: "DEBIT" },
      { name: "x", type: "CREDIT", balance: 0, cutoffDay: 32 },
    ]) {
      const res = await post("/api/accounts", body, { session: user.session });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("Datos inválidos");
      expect(res.body.details).toBeTypeOf("object");
    }
  });
});

describe("GET /api/accounts", () => {
  it("lista con montos numéricos, por tipo y antigüedad", async () => {
    const fresh = await loggedInUser({ categories: false });
    await createAccount(fresh.session, { name: "Ahorro", type: "SAVINGS", balance: 10 });
    await createAccount(fresh.session, { name: "Débito", type: "DEBIT", balance: 20 });
    await createAccount(fresh.session, { name: "Crédito", type: "CREDIT", balance: 0, creditLimit: 5000 });

    const res = await get("/api/accounts", { session: fresh.session });
    expect(res.status).toBe(200);
    const accounts = accountDTO.array().parse(res.body);
    expect(accounts.map((a) => a.type)).toEqual(["DEBIT", "CREDIT", "SAVINGS"]);
    expect(accounts[0]).toMatchObject({ name: "Débito", balance: 20, currencyLocked: false });
    expect(accounts[1].creditLimit).toBe(5000);
  });

  it("msiPending: las mensualidades que aún no llegan", async () => {
    const fresh = await loggedInUser({ categories: false });
    const card = await createAccount(fresh.session, { type: "CREDIT", balance: 0 });
    const parent = await prisma.transaction.create({
      data: { userId: fresh.id, accountId: card, type: "EXPENSE", amount: 300, description: "Silla", date: new Date(), isMsi: true, msiInstallments: 3 },
    });
    const day = 86_400_000;
    await prisma.transaction.createMany({
      data: [-day, 30 * day, 60 * day].map((offset) => ({
        userId: fresh.id, accountId: card, type: "EXPENSE" as const, amount: 100, description: "Silla",
        date: new Date(Date.now() + offset), isMsi: true, msiParentId: parent.id,
      })),
    });
    const [account] = accountDTO.array().parse((await get("/api/accounts", { session: fresh.session })).body);
    expect(account.msiPending).toBe(200);
  });

  it("currencyLocked con transferencias", async () => {
    const fresh = await loggedInUser({ categories: false });
    const a = await createAccount(fresh.session, { name: "A", balance: 100 });
    const b = await createAccount(fresh.session, { name: "B" });
    await createTransaction(fresh.session, { type: "TRANSFER", accountId: a, transferAccountId: b, amount: 10 });
    const res = await get("/api/accounts", { session: fresh.session });
    expect(res.body.every((x: { currencyLocked: boolean }) => x.currencyLocked)).toBe(true);
  });
});

describe("PATCH /api/accounts/:id", () => {
  it("cambiar el balance registra un «Ajuste de cuenta»", async () => {
    const id = await createAccount(user.session, { balance: 100 });
    const res = await patch(`/api/accounts/${id}`, { name: "Renombrada", balance: 80 }, { session: user.session });
    expect(res.status).toBe(200);
    expect(accountRow.parse(res.body)).toMatchObject({ name: "Renombrada", balance: "80" });

    const txs = await get(`/api/transactions?accountId=${id}`, { session: user.session });
    const adjustment = txs.body.find((t: { isAdjustment: boolean; isInitialBalance: boolean }) => t.isAdjustment && !t.isInitialBalance);
    expect(adjustment).toMatchObject({ type: "EXPENSE", amount: 20 });
  });

  it("al pasar a vales deja de contar en el balance", async () => {
    const id = await createAccount(user.session, { balance: 100 });
    const res = await patch(`/api/accounts/${id}`, { type: "VOUCHER", includeInBalance: true }, { session: user.session });
    expect(accountRow.parse(res.body)).toMatchObject({ type: "VOUCHER", includeInBalance: false });
  });

  it("el mismo balance no crea ajuste", async () => {
    const id = await createAccount(user.session, { balance: 100 });
    await patch(`/api/accounts/${id}`, { balance: 100 }, { session: user.session });
    expect(await prisma.transaction.count({ where: { accountId: id } })).toBe(1);
  });

  it("moneda: no permitida → 400; con transferencias → 400", async () => {
    const id = await createAccount(user.session);
    const eur = await patch(`/api/accounts/${id}`, { currency: "EUR" }, { session: user.session });
    expect(eur.status).toBe(400);
    expect(eur.body).toEqual({ error: "Agrega EUR a tus monedas en Mi perfil para usarla" });

    const other = await createAccount(user.session, { balance: 50 });
    await createTransaction(user.session, { type: "TRANSFER", accountId: other, transferAccountId: id, amount: 5 });
    const locked = await patch(`/api/accounts/${id}`, { currency: "USD" }, { session: user.session });
    expect(locked.status).toBe(400);
    expect(locked.body).toEqual({ error: "La cuenta tiene transferencias: su moneda no se puede cambiar" });

    const free = await createAccount(user.session);
    const ok = await patch(`/api/accounts/${free}`, { currency: "USD" }, { session: user.session });
    expect(ok.status).toBe(200);
    expect(ok.body.currency).toBe("USD");
  });

  it("inexistente → 404; datos inválidos → 400", async () => {
    expect((await patch("/api/accounts/no-existe", { name: "x" }, { session: user.session })).status).toBe(404);
    const id = await createAccount(user.session);
    const bad = await patch(`/api/accounts/${id}`, { type: "OTRA" }, { session: user.session });
    expect(bad.status).toBe(400);
    expect(bad.body).toEqual({ error: "Datos inválidos" });
  });
});

describe("nombres repetidos", () => {
  it("no se puede crear ni renombrar a uno que ya existe, aunque esté archivado", async () => {
    const { session } = await loggedInUser({ categories: false });
    const id = await createAccount(session, { name: "Nómina" });
    const other = await createAccount(session, { name: "Otra" });
    const create = (name: string) => post("/api/accounts", { name, type: "CASH", balance: 0 }, { session });

    const active = await create(" nomina ");
    expect(active.status).toBe(409);
    expect(active.body).toEqual({ error: "Ya tienes una cuenta llamada «Nómina»" });
    expect((await patch(`/api/accounts/${other}`, { name: "NÓMINA" }, { session })).status).toBe(409);
    // Cambiarle a la misma las mayúsculas sí se puede
    expect((await patch(`/api/accounts/${id}`, { name: "NÓMINA" }, { session })).status).toBe(200);

    await del(`/api/accounts/${id}`, { session });
    const archived = await create("Nómina");
    expect(archived.status).toBe(409);
    expect(archived.body.error).toBe("Ya tienes una cuenta archivada llamada «NÓMINA»: reactívala o usa otro nombre");
  });

  it("otro usuario sí puede usar el mismo", async () => {
    await createAccount(user.session, { name: "Compartido" });
    const other = await loggedInUser({ categories: false });
    await createAccount(other.session, { name: "Compartido" });
  });
});

describe("DELETE /api/accounts/:id (archivar)", () => {
  it("conserva movimientos, transferencias y balance real; se puede reactivar", async () => {
    const { session } = await loggedInUser({ categories: false });
    const id = await createAccount(session, { balance: 100 });
    const other = await createAccount(session, { balance: 0 });
    const transfer = await createTransaction(session, { type: "TRANSFER", accountId: id, transferAccountId: other, amount: 40 });
    const realBalance = async () => (await get("/api/dashboard", { session })).body.balance.realBalance;
    const ids = async (query = "") =>
      accountDTO.array().parse((await get(`/api/accounts${query}`, { session })).body).map((a) => a.id);
    expect(await realBalance()).toBe(100);

    // Con force, como la mandan las apps instaladas anteriores
    const res = await del(`/api/accounts/${id}?force=true`, { session });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, deletedTxs: 0, convertedTransfers: 0, deletedSubs: 0 });
    expect(await ids()).toEqual([other]);
    expect(await ids("?archived=true")).toEqual([id]);
    expect(await realBalance()).toBe(100);
    expect((await get("/api/transactions", { session })).body).toHaveLength(2);

    const options = formOptions.parse((await get("/api/transactions/form-options", { session })).body);
    expect(options.accounts.map((a) => a.id)).toEqual([other]);
    expect(options.archivedAccounts.map((a) => a.id)).toEqual([id]);

    // Lo que ya tenía se puede corregir
    expect((await patch(`/api/transactions/${transfer}`, { amount: 30 }, { session })).status).toBe(200);
    expect(await accountBalance(id)).toBe(70);

    expect((await post(`/api/accounts/${id}/restore`, {}, { session })).status).toBe(200);
    expect(await ids("?archived=true")).toEqual([]);
    expect(await ids()).toHaveLength(2);
  });

  it("archivada no recibe movimientos, transferencias ni suscripciones", async () => {
    const { session } = await loggedInUser({ categories: false });
    const id = await createAccount(session, { name: "Vieja" });
    const other = await createAccount(session, { balance: 50 });
    const expense = await createTransaction(session, { accountId: other, amount: 5 });
    await del(`/api/accounts/${id}`, { session });
    const base = { amount: 1, date: "2026-03-10", description: "x" };
    const results = await Promise.all([
      post("/api/transactions", { ...base, type: "EXPENSE", accountId: id }, { session }),
      post("/api/transactions", { ...base, type: "TRANSFER", accountId: other, transferAccountId: id }, { session }),
      patch(`/api/transactions/${expense}`, { accountId: id }, { session }),
      post("/api/subscriptions", { name: "s", amount: 1, billingDay: 1, accountId: id }, { session }),
    ]);
    for (const res of results) {
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "La cuenta «Vieja» está archivada: reactívala para usarla" });
    }
  });

  it("con suscripciones activas → 409", async () => {
    const id = await createAccount(user.session);
    const sub = await post("/api/subscriptions", { name: "Streaming", amount: 100, billingDay: 28, accountId: id }, { session: user.session });
    const blocked = await del(`/api/accounts/${id}`, { session: user.session });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error).toContain("1 suscripción activa");

    await patch(`/api/subscriptions/${sub.body.id}`, { isActive: false }, { session: user.session });
    expect((await del(`/api/accounts/${id}`, { session: user.session })).status).toBe(200);
    const activate = await patch(`/api/subscriptions/${sub.body.id}`, { isActive: true }, { session: user.session });
    expect(activate.status).toBe(400);
  });

  it("?check=true informa el uso sin archivar", async () => {
    const id = await createAccount(user.session, { balance: 10 });
    const res = await del(`/api/accounts/${id}?check=true`, { session: user.session });
    expect(accountUsage.parse(res.body)).toEqual({ txCount: 1, ownTxCount: 1, transferCount: 0, subCount: 0 });
    expect((await prisma.account.findUniqueOrThrow({ where: { id } })).archivedAt).toBeNull();
  });

  it("inexistente o de otro usuario → 404", async () => {
    const other = await loggedInUser({ categories: false });
    const id = await createAccount(other.session);
    for (const path of ["no-existe", id]) {
      expect((await del(`/api/accounts/${path}`, { session: user.session })).status).toBe(404);
      expect((await post(`/api/accounts/${path}/restore`, {}, { session: user.session })).status).toBe(404);
    }
  });
});

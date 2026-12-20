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
import { accountDTO, accountRow, accountUsage, transactionDTO } from "./helpers/schemas";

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

describe("DELETE /api/accounts/:id", () => {
  it("sin uso se borra directo", async () => {
    const id = await createAccount(user.session);
    const res = await del(`/api/accounts/${id}`, { session: user.session });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, deletedTxs: 0, convertedTransfers: 0, deletedSubs: 0 });
  });

  it("?check=true informa el uso sin borrar", async () => {
    const id = await createAccount(user.session, { balance: 10 });
    const res = await del(`/api/accounts/${id}?check=true`, { session: user.session });
    expect(res.status).toBe(200);
    expect(accountUsage.parse(res.body)).toEqual({ txCount: 1, ownTxCount: 1, transferCount: 0, subCount: 0 });
    expect(await prisma.account.findUnique({ where: { id } })).not.toBeNull();
  });

  it("en uso → 409; con ?force=true borra y convierte las transferencias", async () => {
    const id = await createAccount(user.session, { balance: 100 });
    const other = await createAccount(user.session, { balance: 0 });
    await createTransaction(user.session, { type: "TRANSFER", accountId: id, transferAccountId: other, amount: 40 });

    const blocked = await del(`/api/accounts/${id}`, { session: user.session });
    expect(blocked.status).toBe(409);
    expect(blocked.body).toMatchObject({
      error: "Cuenta en uso",
      txCount: 2,
      ownTxCount: 1,
      transferCount: 1,
      subCount: 0,
    });
    expect(blocked.body.message).toBeTypeOf("string");

    const forced = await del(`/api/accounts/${id}?force=true`, { session: user.session });
    expect(forced.status).toBe(200);
    expect(forced.body).toEqual({ ok: true, deletedTxs: 1, convertedTransfers: 1, deletedSubs: 0 });
    // La otra cuenta conserva su mitad y su balance
    expect(await accountBalance(other)).toBe(40);
    const left = await get(`/api/transactions?accountId=${other}`, { session: user.session });
    expect(left.body).toHaveLength(1);
    expect(left.body[0].type).toBe("INCOME");
  });

  it("inexistente → 404", async () => {
    const res = await del("/api/accounts/no-existe", { session: user.session });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "No encontrado" });
  });

  it("borra también sus suscripciones", async () => {
    const id = await createAccount(user.session);
    await post(
      "/api/subscriptions",
      { name: "Streaming", amount: 100, billingDay: 28, accountId: id, isActive: false },
      { session: user.session }
    );
    const res = await del(`/api/accounts/${id}?force=true`, { session: user.session });
    expect(res.body).toMatchObject({ ok: true, deletedSubs: 1 });
  });
});

import { beforeAll, describe, expect, it } from "vitest";
import {
  balanceOf,
  createAccount,
  expectShape,
  newSession,
  prisma,
  subcategory,
  today,
  type Session,
} from "./helpers";

let s: Session;
beforeAll(async () => {
  s = await newSession({ secondaryCurrencies: ["USD"], manualRates: { USD: 18 } });
});

describe("GET /api/accounts", () => {
  it("lista las cuentas del usuario", async () => {
    await createAccount(s, { name: "Para listar" });
    const res = await s.call("/api/accounts");
    expect(res.status).toBe(200);
    expectShape(res);
    expect(res.body.some((a: { name: string }) => a.name === "Para listar")).toBe(true);
  });

  it("no incluye las de otro usuario", async () => {
    const other = await newSession();
    await createAccount(other, { name: "Ajena" });
    const res = await s.call("/api/accounts");
    expect(res.body.some((a: { name: string }) => a.name === "Ajena")).toBe(false);
  });
});

describe("POST /api/accounts", () => {
  it("crea la cuenta con el balance inicial como movimiento", async () => {
    const res = await s.call("/api/accounts", {
      json: { name: "Débito", type: "DEBIT", balance: 1500.5 },
    });
    expect(res.status).toBe(201);
    expectShape(res);
    expect(res.body.currency).toBe("MXN");
    expect(Number(res.body.balance)).toBe(1500.5);
    const initial = await prisma.transaction.count({ where: { accountId: res.body.id } });
    expect(initial).toBe(1);
  });

  it("tarjeta de crédito con límite y días de corte y pago", async () => {
    const res = await s.call("/api/accounts", {
      json: {
        name: "Tarjeta",
        type: "CREDIT",
        balance: 0,
        creditLimit: 20000,
        cutoffDay: 5,
        paymentDay: 25,
      },
    });
    expect(res.status).toBe(201);
    expectShape(res);
    expect(Number(res.body.creditLimit)).toBe(20000);
    expect(res.body.cutoffDay).toBe(5);
  });

  it("los vales no cuentan en el balance y una débito ignora el límite", async () => {
    const voucher = await createAccount(s, { type: "VOUCHER", includeInBalance: true });
    expect(voucher.includeInBalance).toBe(false);
    const debit = await createAccount(s, { type: "DEBIT", creditLimit: 500, cutoffDay: 3 });
    expect(debit.creditLimit).toBeNull();
    expect(debit.cutoffDay).toBeNull();
  });

  it("en una moneda secundaria", async () => {
    const acc = await createAccount(s, { currency: "USD" });
    expect(acc.currency).toBe("USD");
  });

  it("400 en una moneda que el usuario no tiene", async () => {
    const res = await s.call("/api/accounts", {
      json: { name: "x", type: "DEBIT", balance: 0, currency: "EUR" },
    });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Agrega EUR a tus monedas en Mi perfil para usarla" });
  });

  it("400 con datos inválidos, con el detalle", async () => {
    const res = await s.call("/api/accounts", { json: { name: "", type: "OTRA" } });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Datos inválidos");
    expect(res.body.details).toBeTypeOf("object");
  });
});

describe("PATCH /api/accounts/:id", () => {
  it("cambia los datos", async () => {
    const acc = await createAccount(s);
    const res = await s.call(`/api/accounts/${acc.id}`, {
      method: "PATCH",
      json: { name: "Renombrada", includeInBalance: false },
    });
    expect(res.status).toBe(200);
    expectShape(res);
    expect(res.body.name).toBe("Renombrada");
    expect(res.body.includeInBalance).toBe(false);
  });

  it("un balance nuevo se registra como ajuste", async () => {
    const acc = await createAccount(s, { balance: 1000 });
    const res = await s.call(`/api/accounts/${acc.id}`, {
      method: "PATCH",
      json: { balance: 1200 },
    });
    expect(res.status).toBe(200);
    expect(Number(res.body.balance)).toBe(1200);
    expect(await prisma.transaction.count({ where: { accountId: acc.id } })).toBe(2);
  });

  it("400 al cambiar a una moneda que el usuario no tiene", async () => {
    const acc = await createAccount(s);
    const res = await s.call(`/api/accounts/${acc.id}`, {
      method: "PATCH",
      json: { currency: "EUR" },
    });
    expect(res.status).toBe(400);
  });

  it("400 al cambiar la moneda de una cuenta con transferencias", async () => {
    const a = await createAccount(s);
    const b = await createAccount(s);
    await s.call("/api/transactions", {
      json: {
        type: "TRANSFER",
        amount: 10,
        date: today(),
        description: "t",
        accountId: a.id,
        transferAccountId: b.id,
      },
    });
    const res = await s.call(`/api/accounts/${a.id}`, {
      method: "PATCH",
      json: { currency: "USD" },
    });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: "La cuenta tiene transferencias: su moneda no se puede cambiar",
    });
  });

  it("400 con datos inválidos", async () => {
    const acc = await createAccount(s);
    const res = await s.call(`/api/accounts/${acc.id}`, {
      method: "PATCH",
      json: { cutoffDay: 40 },
    });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Datos inválidos" });
  });

  it("404 con la cuenta de otro usuario", async () => {
    const other = await newSession();
    const acc = await createAccount(other);
    const res = await s.call(`/api/accounts/${acc.id}`, { method: "PATCH", json: { name: "x" } });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "No encontrado" });
  });
});

describe("DELETE /api/accounts/:id", () => {
  it("?check=true informa el uso sin borrar", async () => {
    const acc = await createAccount(s);
    const res = await s.call(`/api/accounts/${acc.id}?check=true`, { method: "DELETE" });
    expect(res.status).toBe(200);
    expectShape(res);
    expect(res.body).toEqual({ txCount: 1, ownTxCount: 1, transferCount: 0, subCount: 0 });
    expect(await prisma.account.count({ where: { id: acc.id } })).toBe(1);
  });

  it("409 si tiene movimientos, sin ?force", async () => {
    const acc = await createAccount(s);
    const res = await s.call(`/api/accounts/${acc.id}`, { method: "DELETE" });
    expect(res.status).toBe(409);
    expectShape(res);
    expect(res.body.error).toBe("Cuenta en uso");
  });

  it("con ?force=true borra la cuenta y sus movimientos, y la otra cuenta conserva su mitad de la transferencia", async () => {
    const a = await createAccount(s, { balance: 1000 });
    const b = await createAccount(s, { balance: 0 });
    const { id: categoryId } = await subcategory(s.user.id);
    await s.call("/api/transactions", {
      json: { type: "EXPENSE", amount: 50, date: today(), description: "g", accountId: a.id, categoryId },
    });
    await s.call("/api/transactions", {
      json: {
        type: "TRANSFER",
        amount: 100,
        date: today(),
        description: "t",
        accountId: a.id,
        transferAccountId: b.id,
      },
    });
    const res = await s.call(`/api/accounts/${a.id}?force=true`, { method: "DELETE" });
    expect(res.status).toBe(200);
    expectShape(res);
    expect(res.body).toEqual({ ok: true, deletedTxs: 2, convertedTransfers: 1, deletedSubs: 0 });
    expect(await prisma.account.count({ where: { id: a.id } })).toBe(0);
    expect(await balanceOf(b.id)).toBe(100);
  });

  it("404 con la cuenta de otro usuario", async () => {
    const other = await newSession();
    const acc = await createAccount(other);
    const res = await s.call(`/api/accounts/${acc.id}`, { method: "DELETE" });
    expect(res.status).toBe(404);
  });
});

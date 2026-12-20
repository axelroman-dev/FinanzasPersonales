import { beforeAll, describe, expect, it } from "vitest";
import { del, get, patch, post } from "./helpers/http";
import { createAccount, loggedInUser, prisma, subcategory, type LoggedIn } from "./helpers/fixtures";
import { subscriptionRow, subscriptionsList } from "./helpers/schemas";

let user: LoggedIn;
let accountId: string;
let categoryId: string;
beforeAll(async () => {
  user = await loggedInUser({ secondaryCurrencies: ["USD"], manualRates: { USD: 20 } });
  accountId = await createAccount(user.session, { name: "Tarjeta", type: "CREDIT", balance: 0 });
  categoryId = await subcategory(user.session, "EXPENSE");
});

// Un día que no sea hoy: así crear una suscripción no la cobra en el acto
const otherDay = new Date().getDate() === 15 ? 16 : 15;

describe("POST /api/subscriptions", () => {
  it("crea una mensual (201) con la moneda de la cuenta", async () => {
    const res = await post(
      "/api/subscriptions",
      { name: "Música", amount: 129, billingDay: otherDay, accountId, categoryId },
      { session: user.session }
    );
    expect(res.status).toBe(201);
    expect(subscriptionRow.parse(res.body)).toMatchObject({
      name: "Música",
      amount: "129",
      currency: "MXN",
      frequency: "MONTHLY",
      billingMonth: null,
      isActive: true,
      categoryId,
    });
  });

  it("anual: requiere mes (400 sin él)", async () => {
    const bad = await post(
      "/api/subscriptions",
      { name: "Dominio", amount: 300, billingDay: otherDay, frequency: "YEARLY", accountId },
      { session: user.session }
    );
    expect(bad.status).toBe(400);
    expect(bad.body).toEqual({ error: "Datos inválidos" });

    const ok = await post(
      "/api/subscriptions",
      { name: "Dominio", amount: 300, billingDay: otherDay, frequency: "YEARLY", billingMonth: 6, accountId },
      { session: user.session }
    );
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({ frequency: "YEARLY", billingMonth: 6 });
  });

  it("en otra moneda permitida (201); en una que no tiene → 400", async () => {
    const usd = await post(
      "/api/subscriptions",
      { name: "Nube", amount: 5, currency: "USD", billingDay: otherDay, accountId },
      { session: user.session }
    );
    expect(usd.status).toBe(201);
    expect(usd.body.currency).toBe("USD");

    const eur = await post(
      "/api/subscriptions",
      { name: "x", amount: 5, currency: "EUR", billingDay: otherDay, accountId },
      { session: user.session }
    );
    expect(eur.status).toBe(400);
    expect(eur.body).toEqual({ error: "Agrega EUR a tus monedas en Mi perfil para usarla" });
  });

  it("cuenta ajena → 404; categoría principal o de ingreso → 400", async () => {
    const missing = await post(
      "/api/subscriptions",
      { name: "x", amount: 1, billingDay: 1, accountId: "no-existe" },
      { session: user.session }
    );
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ error: "Cuenta no encontrada" });

    const tree = await get("/api/categories", { session: user.session });
    const root = tree.body.find((c: { kind: string }) => c.kind === "EXPENSE");
    const income = await subcategory(user.session, "INCOME");
    for (const cat of [root.id, income]) {
      const res = await post(
        "/api/subscriptions",
        { name: "x", amount: 1, billingDay: 1, accountId, categoryId: cat },
        { session: user.session }
      );
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: "Elige una subcategoría de gasto" });
    }
  });

  it("los cobros vencidos se registran al consultar (GET)", async () => {
    const card = await createAccount(user.session, { type: "CREDIT", balance: 0 });
    const res = await post(
      "/api/subscriptions",
      { name: "Vencida", amount: 50, billingDay: otherDay, accountId: card },
      { session: user.session }
    );
    expect(res.status).toBe(201);
    // El cobro de hoy es a las 12:00 locales: para no depender de la hora,
    // se deja uno vencido (ayer) directo en la base
    await prisma.subscription.update({
      where: { id: res.body.id },
      data: { nextChargeAt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    });
    await get("/api/subscriptions", { session: user.session });
    const charges = await prisma.transaction.findMany({ where: { subscriptionId: res.body.id } });
    expect(charges).toHaveLength(1);
    expect(Number(charges[0].amount)).toBe(50);
  });
});

// El día 1 no hay ninguna fecha de este mes que ya haya pasado
describe.skipIf(new Date().getDate() === 1)("chargeThisMonth: ya se pagó este mes", () => {
  const yesterday = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - 1, 12);
  const body = { name: "Ya pagada", amount: 100, billingDay: yesterday.getDate() };
  const charges = (id: string) => prisma.transaction.findMany({ where: { subscriptionId: id } });

  it("al crearla registra el gasto en su fecha, baja el saldo y no lo repite", async () => {
    const fresh = await loggedInUser();
    const acc = await createAccount(fresh.session, { balance: 1000 });
    const res = await post("/api/subscriptions", { ...body, accountId: acc, chargeThisMonth: true }, { session: fresh.session });
    expect(res.status).toBe(201);
    const list = subscriptionsList.parse((await get("/api/subscriptions", { session: fresh.session })).body);
    expect(list.subscriptions[0]).toMatchObject({ monthStatus: "PAID", paidAt: yesterday.toISOString() });
    expect(new Date(list.subscriptions[0].nextChargeAt!).getTime()).toBeGreaterThan(Date.now());
    expect(await charges(res.body.id)).toMatchObject([{ type: "EXPENSE", description: "Ya pagada", date: yesterday }]);
    const account = await prisma.account.findUniqueOrThrow({ where: { id: acc } });
    expect(Number(account.balance)).toBe(900);
  });

  it("en una que ya existe, una sola vez; sin pedirlo no se registra", async () => {
    const fresh = await loggedInUser();
    const acc = await createAccount(fresh.session, { balance: 1000 });
    const { body: sub } = await post("/api/subscriptions", { ...body, accountId: acc }, { session: fresh.session });
    expect(await charges(sub.id)).toHaveLength(0);
    for (let i = 0; i < 2; i++) {
      const res = await patch(`/api/subscriptions/${sub.id}`, { chargeThisMonth: true }, { session: fresh.session });
      expect(res.status).toBe(200);
      expect(await charges(sub.id)).toHaveLength(1);
    }
  });

  it("en otra moneda se convierte; pausada no se registra", async () => {
    const usd = await post(
      "/api/subscriptions",
      { ...body, amount: 10, currency: "USD", accountId, chargeThisMonth: true },
      { session: user.session }
    );
    const [charge] = await charges(usd.body.id);
    expect(Number(charge.amount)).toBe(200);
    const paused = await post("/api/subscriptions", { ...body, accountId, isActive: false }, { session: user.session });
    await patch(`/api/subscriptions/${paused.body.id}`, { chargeThisMonth: true }, { session: user.session });
    expect(await charges(paused.body.id)).toHaveLength(0);
  });
});

describe("GET /api/subscriptions", () => {
  it("lista con resumen, balance y tasas", async () => {
    const fresh = await loggedInUser();
    const acc = await createAccount(fresh.session, { name: "Débito", balance: 1000 });
    const cat = await subcategory(fresh.session, "EXPENSE");
    await post(
      "/api/subscriptions",
      { name: "Gimnasio", amount: 500, billingDay: otherDay, accountId: acc, categoryId: cat },
      { session: fresh.session }
    );
    await post(
      "/api/subscriptions",
      { name: "Pausada", amount: 10, billingDay: otherDay, accountId: acc, isActive: false },
      { session: fresh.session }
    );

    const res = await get("/api/subscriptions", { session: fresh.session });
    expect(res.status).toBe(200);
    const list = subscriptionsList.parse(res.body);
    expect(list.subscriptions.map((s) => s.name)).toEqual(["Gimnasio", "Pausada"]);
    expect(list.subscriptions[0]).toMatchObject({
      amount: 500,
      accountName: "Débito",
      accountCurrency: "MXN",
      accountRate: 1,
      monthStatus: "PENDING",
      paidAt: null,
    });
    expect(list.subscriptions[0].categoryLabel).toContain(" › ");
    expect(list.subscriptions[0].nextChargeAt).not.toBeNull();
    expect(list.subscriptions[1]).toMatchObject({ isActive: false, nextChargeAt: null, monthStatus: null });
    expect(list.summary.activeTotal).toBe(500);
    expect(list.rates.base).toBe("MXN");
  });

  it("paidAt es la fecha del cobro de este mes", async () => {
    const fresh = await loggedInUser();
    const acc = await createAccount(fresh.session, { balance: 1000 });
    const sub = await post(
      "/api/subscriptions",
      { name: "Pagada", amount: 100, billingDay: otherDay, accountId: acc },
      { session: fresh.session }
    );
    const now = new Date();
    const date = new Date(now.getFullYear(), now.getMonth(), 1, 12);
    const { userId } = await prisma.subscription.findUniqueOrThrow({ where: { id: sub.body.id } });
    await prisma.transaction.create({
      data: { userId, accountId: acc, subscriptionId: sub.body.id, type: "EXPENSE", amount: 100, date, description: "Pagada" },
    });
    const list = subscriptionsList.parse((await get("/api/subscriptions", { session: fresh.session })).body);
    expect(list.subscriptions[0]).toMatchObject({ monthStatus: "PAID", paidAt: date.toISOString() });
    expect(list.summary).toMatchObject({ paidTotal: 100, pendingTotal: 0 });
  });
});

describe("PATCH /api/subscriptions/:id", () => {
  it("edita y cambia de mensual a anual", async () => {
    const created = await post(
      "/api/subscriptions",
      { name: "Editable", amount: 100, billingDay: otherDay, accountId },
      { session: user.session }
    );
    const res = await patch(
      `/api/subscriptions/${created.body.id}`,
      { name: "Editada", amount: 150, frequency: "YEARLY", billingMonth: 3 },
      { session: user.session }
    );
    expect(res.status).toBe(200);
    expect(subscriptionRow.parse(res.body)).toMatchObject({
      name: "Editada",
      amount: "150",
      frequency: "YEARLY",
      billingMonth: 3,
    });

    const back = await patch(`/api/subscriptions/${created.body.id}`, { frequency: "MONTHLY" }, { session: user.session });
    expect(back.body).toMatchObject({ frequency: "MONTHLY", billingMonth: null });
  });

  it("anual sin mes → 400; inexistente → 404; datos inválidos → 400", async () => {
    const created = await post(
      "/api/subscriptions",
      { name: "x", amount: 1, billingDay: otherDay, accountId },
      { session: user.session }
    );
    const yearly = await patch(`/api/subscriptions/${created.body.id}`, { frequency: "YEARLY" }, { session: user.session });
    expect(yearly.status).toBe(400);
    expect(yearly.body).toEqual({ error: "Elige el mes de cobro" });

    expect((await patch("/api/subscriptions/no-existe", { name: "x" }, { session: user.session })).status).toBe(404);

    const bad = await patch(`/api/subscriptions/${created.body.id}`, { amount: 0 }, { session: user.session });
    expect(bad.status).toBe(400);
    expect(bad.body).toEqual({ error: "Datos inválidos" });

    const badAccount = await patch(`/api/subscriptions/${created.body.id}`, { accountId: "no-existe" }, { session: user.session });
    expect(badAccount.status).toBe(404);
    expect(badAccount.body).toEqual({ error: "Cuenta no encontrada" });
  });
});

describe("DELETE /api/subscriptions/:id", () => {
  it("la borra; la segunda vez → 404", async () => {
    const created = await post(
      "/api/subscriptions",
      { name: "Borrar", amount: 1, billingDay: otherDay, accountId },
      { session: user.session }
    );
    const res = await del(`/api/subscriptions/${created.body.id}`, { session: user.session });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    const again = await del(`/api/subscriptions/${created.body.id}`, { session: user.session });
    expect(again.status).toBe(404);
    expect(again.body).toEqual({ error: "No encontrado" });
  });
});

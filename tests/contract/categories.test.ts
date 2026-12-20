import { beforeAll, describe, expect, it } from "vitest";
import { del, get, patch, post } from "./helpers/http";
import {
  createAccount,
  createTransaction,
  loggedInUser,
  prisma,
  type LoggedIn,
} from "./helpers/fixtures";
import { categoryMonthTotals, categoryNode, categoryRow } from "./helpers/schemas";

let user: LoggedIn;
beforeAll(async () => {
  user = await loggedInUser();
});

describe("GET /api/categories", () => {
  it("devuelve el árbol con las predeterminadas", async () => {
    const res = await get("/api/categories", { session: user.session });
    expect(res.status).toBe(200);
    const tree = categoryNode.array().parse(res.body);
    expect(tree.length).toBeGreaterThan(0);
    expect(tree.some((c) => c.kind === "EXPENSE" && c.children.length > 0)).toBe(true);
    expect(tree.some((c) => c.kind === "INCOME")).toBe(true);
    for (const root of tree) {
      expect(root.parentId).toBeNull();
      for (const child of root.children) expect(child.parentId).toBe(root.id);
    }
  });

  it("un usuario sin categorías recibe []", async () => {
    const empty = await loggedInUser({ categories: false });
    const res = await get("/api/categories", { session: empty.session });
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});

describe("POST /api/categories", () => {
  it("crea una principal (201) y una subcategoría que hereda tipo y color", async () => {
    const root = await post(
      "/api/categories",
      { name: "Mascotas", kind: "EXPENSE", color: "#10b981", icon: null },
      { session: user.session }
    );
    expect(root.status).toBe(201);
    const parent = categoryRow.parse(root.body);
    expect(parent).toMatchObject({ name: "Mascotas", kind: "EXPENSE", color: "#10b981", parentId: null });

    const child = await post(
      "/api/categories",
      { name: "Veterinario", parentId: parent.id, kind: "INCOME", color: "#000000" },
      { session: user.session }
    );
    expect(child.status).toBe(201);
    expect(categoryRow.parse(child.body)).toMatchObject({
      parentId: parent.id,
      kind: "EXPENSE",
      color: "#10b981",
    });
  });

  it("sin kind, es de gasto", async () => {
    const res = await post("/api/categories", { name: "Sin tipo" }, { session: user.session });
    expect(res.status).toBe(201);
    expect(res.body.kind).toBe("EXPENSE");
  });

  it("nombre repetido en el mismo nivel → 409", async () => {
    await post("/api/categories", { name: "Repetida" }, { session: user.session });
    const res = await post("/api/categories", { name: "Repetida" }, { session: user.session });
    // También entre principales (parentId null): el índice único usa
    // NULLS NOT DISTINCT
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Ya existe una categoría con ese nombre" });

    const parent = await post("/api/categories", { name: "Padre único" }, { session: user.session });
    await post("/api/categories", { name: "Hija", parentId: parent.body.id }, { session: user.session });
    const dup = await post("/api/categories", { name: "Hija", parentId: parent.body.id }, { session: user.session });
    expect(dup.status).toBe(409);
    expect(dup.body).toEqual({ error: "Ya existe una categoría con ese nombre" });
  });

  it("renombrar una principal al nombre de otra → 409", async () => {
    await post("/api/categories", { name: "Ocupada" }, { session: user.session });
    const other = await post("/api/categories", { name: "Libre" }, { session: user.session });
    const res = await patch(`/api/categories/${other.body.id}`, { name: "Ocupada" }, { session: user.session });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Ya existe una categoría con ese nombre" });
  });

  it("otro usuario puede tener una principal con el mismo nombre", async () => {
    await post("/api/categories", { name: "Compartida" }, { session: user.session });
    const other = await loggedInUser();
    const res = await post("/api/categories", { name: "Compartida" }, { session: other.session });
    expect(res.status).toBe(201);
  });

  it("datos inválidos → 400 con details", async () => {
    for (const body of [{ name: "" }, { name: "x".repeat(51) }, { name: "x", kind: "INTERNAL" }, { name: "x", icon: "no-existe" }]) {
      const res = await post("/api/categories", body, { session: user.session });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("Datos inválidos");
      expect(res.body.details).toBeTypeOf("object");
    }
  });

  it("padre de otro usuario o inexistente → 404", async () => {
    const other = await loggedInUser();
    const otherTree = await get("/api/categories", { session: other.session });
    const res = await post(
      "/api/categories",
      { name: "Intrusa", parentId: otherTree.body[0].id },
      { session: user.session }
    );
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Categoría padre no encontrada" });
  });

  it("subcategoría de una subcategoría → 400", async () => {
    const tree = await get("/api/categories", { session: user.session });
    const child = tree.body.find((c: { children: unknown[] }) => c.children.length > 0).children[0];
    const res = await post("/api/categories", { name: "Nieta", parentId: child.id }, { session: user.session });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "No se permiten subcategorías de subcategorías" });
  });
});

describe("PATCH /api/categories/:id", () => {
  it("edita una principal y propaga tipo y color a sus hijas", async () => {
    const parent = await post("/api/categories", { name: "Editable", color: "#111111" }, { session: user.session });
    const child = await post("/api/categories", { name: "Hija editable", parentId: parent.body.id }, { session: user.session });

    const res = await patch(
      `/api/categories/${parent.body.id}`,
      { name: "Editada", kind: "INCOME", color: "#222222" },
      { session: user.session }
    );
    expect(res.status).toBe(200);
    expect(categoryRow.parse(res.body)).toMatchObject({ name: "Editada", kind: "INCOME", color: "#222222" });

    const db = await prisma.category.findUniqueOrThrow({ where: { id: child.body.id } });
    expect(db.kind).toBe("INCOME");
    expect(db.color).toBe("#222222");
  });

  it("en una subcategoría ignora tipo y color", async () => {
    const parent = await post("/api/categories", { name: "Padre fijo", color: "#333333" }, { session: user.session });
    const child = await post("/api/categories", { name: "Hija fija", parentId: parent.body.id }, { session: user.session });
    const res = await patch(
      `/api/categories/${child.body.id}`,
      { name: "Renombrada", kind: "INCOME", color: "#ffffff" },
      { session: user.session }
    );
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: "Renombrada", kind: "EXPENSE", color: "#333333" });
  });

  it("de otro usuario → 404; datos inválidos → 400", async () => {
    const other = await loggedInUser();
    const otherTree = await get("/api/categories", { session: other.session });
    const res = await patch(`/api/categories/${otherTree.body[0].id}`, { name: "x" }, { session: user.session });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "No encontrado" });

    const mine = await post("/api/categories", { name: "Para validar" }, { session: user.session });
    const bad = await patch(`/api/categories/${mine.body.id}`, { name: "" }, { session: user.session });
    expect(bad.status).toBe(400);
    expect(bad.body).toEqual({ error: "Datos inválidos" });
  });

  it("las internas no se editan ni se borran (400)", async () => {
    // Una cuenta con balance inicial crea la categoría interna
    await createAccount(user.session, { name: "Con balance", balance: 10 });
    const tree = await get("/api/categories", { session: user.session });
    const internal = tree.body.find((c: { kind: string }) => c.kind === "INTERNAL");
    expect(internal).toBeDefined();

    const edit = await patch(`/api/categories/${internal.id}`, { name: "x" }, { session: user.session });
    expect(edit.status).toBe(400);
    expect(edit.body).toEqual({ error: "Las categorías internas no se pueden modificar" });
    const remove = await del(`/api/categories/${internal.id}`, { session: user.session });
    expect(remove.status).toBe(400);
  });
});

describe("categorías ocultas", () => {
  it("se oculta y se vuelve a mostrar, sin tocar a sus hijas", async () => {
    const parent = await post("/api/categories", { name: "Para ocultar" }, { session: user.session });
    const child = await post("/api/categories", { name: "Hija", parentId: parent.body.id }, { session: user.session });
    const find = async () =>
      categoryNode
        .array()
        .parse((await get("/api/categories", { session: user.session })).body)
        .find((c) => c.id === parent.body.id)!;

    const res = await patch(`/api/categories/${parent.body.id}`, { hidden: true }, { session: user.session });
    expect(res.status).toBe(200);
    expect(await find()).toMatchObject({ hidden: true, children: [{ id: child.body.id, hidden: false }] });

    // El nombre sigue ocupado, y se avisa de que está oculta
    const dup = await post("/api/categories", { name: "Para ocultar" }, { session: user.session });
    expect(dup.status).toBe(409);
    expect(dup.body).toEqual({ error: "Ya existe una categoría con ese nombre, y está oculta" });

    await patch(`/api/categories/${parent.body.id}`, { hidden: false }, { session: user.session });
    expect((await find()).hidden).toBe(false);
  });

  it("sus movimientos siguen contando en el mes", async () => {
    const fresh = await loggedInUser();
    const accountId = await createAccount(fresh.session);
    const parent = await post("/api/categories", { name: "Oculta" }, { session: fresh.session });
    const child = await post("/api/categories", { name: "Hija", parentId: parent.body.id }, { session: fresh.session });
    await createTransaction(fresh.session, { accountId, categoryId: child.body.id, amount: 80 });
    await patch(`/api/categories/${parent.body.id}`, { hidden: true }, { session: fresh.session });
    const totals = await get("/api/categories/month-totals", { session: fresh.session });
    expect(totals.body.totals.EXPENSE).toBe(80);
    expect(totals.body.summaries[parent.body.id].total).toBe(80);
  });
});

describe("DELETE /api/categories/:id", () => {
  it("borra una sin uso, con sus hijas", async () => {
    const parent = await post("/api/categories", { name: "Borrable" }, { session: user.session });
    const child = await post("/api/categories", { name: "Hija borrable", parentId: parent.body.id }, { session: user.session });
    const res = await del(`/api/categories/${parent.body.id}`, { session: user.session });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(await prisma.category.findUnique({ where: { id: child.body.id } })).toBeNull();
  });

  it("con movimientos (suyos o de sus hijas) → 409 con usageCount", async () => {
    const parent = await post("/api/categories", { name: "En uso" }, { session: user.session });
    const child = await post("/api/categories", { name: "Hija en uso", parentId: parent.body.id }, { session: user.session });
    const accountId = await createAccount(user.session);
    await createTransaction(user.session, { accountId, categoryId: child.body.id });

    const res = await del(`/api/categories/${parent.body.id}`, { session: user.session });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ usageCount: 1 });
    expect(res.body.error).toBeTypeOf("string");

    const tree = await get("/api/categories", { session: user.session });
    const node = tree.body.find((c: { id: string }) => c.id === parent.body.id);
    expect(node.usageCount).toBe(1);
  });

  it("inexistente → 404", async () => {
    const res = await del("/api/categories/no-existe", { session: user.session });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "No encontrado" });
  });
});

describe("GET /api/categories/month-totals", () => {
  it("suma los movimientos del mes por principal y subcategoría", async () => {
    const fresh = await loggedInUser();
    const accountId = await createAccount(fresh.session);
    const tree = await get("/api/categories", { session: fresh.session });
    const root = tree.body.find((c: { kind: string; children: unknown[] }) => c.kind === "EXPENSE" && c.children.length > 0);
    const sub = root.children[0];
    await createTransaction(fresh.session, { accountId, categoryId: sub.id, amount: 120 });
    await createTransaction(fresh.session, { accountId, categoryId: sub.id, amount: 30 });

    const res = await get("/api/categories/month-totals", { session: fresh.session });
    expect(res.status).toBe(200);
    const totals = categoryMonthTotals.parse(res.body);
    expect(totals.byParent[root.id]).toBe(150);
    const stat = totals.bySubcategory.find((s) => s.subcategoryId === sub.id);
    expect(stat).toMatchObject({ count: 2, total: 150, parentId: root.id, byType: { INCOME: 0, EXPENSE: 150 } });
  });

  it("resume el mes de cada principal y lo compara con los anteriores", async () => {
    const fresh = await loggedInUser();
    const accountId = await createAccount(fresh.session, { balance: 500 });
    const tree = await get("/api/categories", { session: fresh.session });
    const root = tree.body.find((c: { name: string }) => c.name === "Alimentación");
    const sub = root.children[0].id;
    const now = new Date();
    // Día 1: entra en «los mismos días» del mes anterior sea cual sea hoy
    const monthsAgo = (n: number) => new Date(now.getFullYear(), now.getMonth() - n, 1, 12).toISOString();
    const summary = async () =>
      categoryMonthTotals.parse((await get("/api/categories/month-totals", { session: fresh.session })).body);

    await createTransaction(fresh.session, { accountId, categoryId: sub, amount: 120, date: monthsAgo(0) });
    // Sin meses anteriores no hay promedio; el balance inicial no es un ingreso
    let month = await summary();
    expect(month.summaries[root.id]).toEqual({ total: 120, count: 1, previous: 0, average: null });
    expect(month.totals).toEqual({ INCOME: 0, EXPENSE: 120 });

    // Con dos meses de historia se divide entre dos; lo que no tiene categoría suma al total
    await createTransaction(fresh.session, { accountId, categoryId: sub, amount: 100, date: monthsAgo(1) });
    await createTransaction(fresh.session, { accountId, categoryId: sub, amount: 60, date: monthsAgo(2) });
    await createTransaction(fresh.session, { accountId, categoryId: null, amount: 30, date: monthsAgo(0) });
    month = await summary();
    expect(month.summaries[root.id]).toEqual({ total: 120, count: 1, previous: 100, average: 80 });
    expect(month.totals.EXPENSE).toBe(150);

    // Hace cuatro meses ya no entra en el promedio, pero sí da los tres meses
    await createTransaction(fresh.session, { accountId, categoryId: sub, amount: 999, date: monthsAgo(4) });
    month = await summary();
    expect(month.summaries[root.id].average).toBeCloseTo(160 / 3);
  });
});

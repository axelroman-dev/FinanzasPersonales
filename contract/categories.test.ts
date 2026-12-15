import { beforeAll, describe, expect, it } from "vitest";
import {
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
  s = await newSession();
});

async function createRoot(name: string, extra: Record<string, unknown> = {}) {
  const res = await s.call("/api/categories", { json: { name, ...extra } });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body;
}

describe("GET /api/categories", () => {
  it("devuelve el árbol de categorías", async () => {
    const res = await s.call("/api/categories");
    expect(res.status).toBe(200);
    expectShape(res);
    expect(res.body.length).toBeGreaterThan(0);
  });
});

describe("GET /api/categories/month-totals", () => {
  it("totales del mes por categoría", async () => {
    const acc = await createAccount(s);
    const { id: categoryId } = await subcategory(s.user.id);
    await s.call("/api/transactions", {
      json: { type: "EXPENSE", amount: 30, date: today(), description: "g", accountId: acc.id, categoryId },
    });
    const res = await s.call("/api/categories/month-totals");
    expect(res.status).toBe(200);
    expectShape(res);
  });
});

describe("POST /api/categories", () => {
  it("crea una categoría principal", async () => {
    const res = await s.call("/api/categories", {
      json: { name: "Mascotas", kind: "EXPENSE", color: "#ff0000" },
    });
    expect(res.status).toBe(201);
    expectShape(res);
    expect(res.body.parentId).toBeNull();
  });

  it("la subcategoría hereda tipo y color del padre", async () => {
    const parent = await createRoot("Hogar extra", { kind: "INCOME", color: "#00ff00" });
    const res = await s.call("/api/categories", {
      json: { name: "Renta", parentId: parent.id, kind: "EXPENSE", color: "#000000" },
    });
    expect(res.status).toBe(201);
    expect(res.body.kind).toBe("INCOME");
    expect(res.body.color).toBe("#00ff00");
  });

  it("400 para una subcategoría de una subcategoría", async () => {
    const { id } = await subcategory(s.user.id);
    const res = await s.call("/api/categories", { json: { name: "Nieta", parentId: id } });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "No se permiten subcategorías de subcategorías" });
  });

  it("404 con un padre de otro usuario", async () => {
    const other = await newSession();
    const { parentId } = await subcategory(other.user.id);
    const res = await s.call("/api/categories", { json: { name: "x", parentId } });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Categoría padre no encontrada" });
  });

  it("409 con una subcategoría repetida en el mismo padre", async () => {
    const parent = await createRoot("Padre con repetida");
    await s.call("/api/categories", { json: { name: "Repetida", parentId: parent.id } });
    const res = await s.call("/api/categories", { json: { name: "Repetida", parentId: parent.id } });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "Ya existe una categoría con ese nombre" });
  });

  // El índice único (userId, name, parentId) no frena dos principales con el
  // mismo nombre: en Postgres, parentId NULL no choca con otro NULL
  it("acepta dos principales con el mismo nombre (comportamiento actual)", async () => {
    await createRoot("Principal repetida");
    const res = await s.call("/api/categories", { json: { name: "Principal repetida" } });
    expect(res.status).toBe(201);
  });

  it("400 con un ícono que no existe", async () => {
    const res = await s.call("/api/categories", { json: { name: "x", icon: "no-existe" } });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Datos inválidos");
  });
});

describe("PATCH /api/categories/:id", () => {
  it("cambiar el color de una principal lo propaga a sus subcategorías", async () => {
    const parent = await createRoot("Con hijos");
    const child = (await s.call("/api/categories", { json: { name: "Hija", parentId: parent.id } })).body;
    const res = await s.call(`/api/categories/${parent.id}`, {
      method: "PATCH",
      json: { color: "#123456" },
    });
    expect(res.status).toBe(200);
    expectShape(res);
    const updatedChild = await prisma.category.findUniqueOrThrow({ where: { id: child.id } });
    expect(updatedChild.color).toBe("#123456");
  });

  it("400 en una categoría interna", async () => {
    const internal = await prisma.category.findFirst({
      where: { userId: s.user.id, kind: "INTERNAL" },
    });
    // Las internas se crean al primer ajuste de balance
    const acc = await createAccount(s, { balance: 10 });
    await s.call(`/api/accounts/${acc.id}`, { method: "PATCH", json: { balance: 20 } });
    const cat =
      internal ??
      (await prisma.category.findFirstOrThrow({ where: { userId: s.user.id, kind: "INTERNAL" } }));
    const res = await s.call(`/api/categories/${cat.id}`, { method: "PATCH", json: { name: "x" } });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Las categorías internas no se pueden modificar" });
  });

  it("404 con la categoría de otro usuario", async () => {
    const other = await newSession();
    const { id } = await subcategory(other.user.id);
    const res = await s.call(`/api/categories/${id}`, { method: "PATCH", json: { name: "x" } });
    expect(res.status).toBe(404);
  });

  it("400 con datos inválidos", async () => {
    const { id } = await subcategory(s.user.id);
    const res = await s.call(`/api/categories/${id}`, { method: "PATCH", json: { name: "" } });
    expect(res.status).toBe(400);
  });
});

describe("DELETE /api/categories/:id", () => {
  it("borra una categoría sin uso", async () => {
    const cat = await createRoot("Para borrar");
    const res = await s.call(`/api/categories/${cat.id}`, { method: "DELETE" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it("409 si tiene movimientos (suyos o de sus subcategorías)", async () => {
    const parent = await createRoot("En uso");
    const child = (await s.call("/api/categories", { json: { name: "Hija en uso", parentId: parent.id } })).body;
    const acc = await createAccount(s);
    await s.call("/api/transactions", {
      json: { type: "EXPENSE", amount: 1, date: today(), description: "g", accountId: acc.id, categoryId: child.id },
    });
    const res = await s.call(`/api/categories/${parent.id}`, { method: "DELETE" });
    expect(res.status).toBe(409);
    expectShape(res);
    expect(res.body.usageCount).toBe(1);
  });

  it("404 con la categoría de otro usuario", async () => {
    const other = await newSession();
    const { id } = await subcategory(other.user.id);
    const res = await s.call(`/api/categories/${id}`, { method: "DELETE" });
    expect(res.status).toBe(404);
  });
});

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
let expenseCat: string;
let incomeCat: string;

beforeAll(async () => {
  s = await newSession({ secondaryCurrencies: ["USD"], manualRates: { USD: 20 } });
  expenseCat = (await subcategory(s.user.id, "EXPENSE")).id;
  incomeCat = (await subcategory(s.user.id, "INCOME")).id;
});

function tx(data: Record<string, unknown>) {
  return s.call("/api/transactions", {
    json: { type: "EXPENSE", amount: 100, date: today(), description: "Movimiento", ...data },
  });
}

/** PDF mínimo: el servidor reconoce el tipo por sus primeros bytes */
const PDF = new TextEncoder().encode("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

describe("POST /api/transactions", () => {
  it("gasto: resta del balance", async () => {
    const acc = await createAccount(s, { balance: 1000 });
    const res = await tx({ accountId: acc.id, categoryId: expenseCat, amount: 250.5 });
    expect(res.status).toBe(201);
    expectShape(res);
    expect(await balanceOf(acc.id)).toBe(749.5);
  });

  it("ingreso: suma al balance", async () => {
    const acc = await createAccount(s, { balance: 1000 });
    const res = await tx({ type: "INCOME", accountId: acc.id, categoryId: incomeCat });
    expect(res.status).toBe(201);
    expect(await balanceOf(acc.id)).toBe(1100);
  });

  it("transferencia: mueve entre cuentas", async () => {
    const a = await createAccount(s, { balance: 1000 });
    const b = await createAccount(s, { balance: 0 });
    const res = await tx({ type: "TRANSFER", accountId: a.id, transferAccountId: b.id });
    expect(res.status).toBe(201);
    expect(await balanceOf(a.id)).toBe(900);
    expect(await balanceOf(b.id)).toBe(100);
  });

  it("pago de tarjeta: la deuda baja y lleva la categoría interna", async () => {
    const debit = await createAccount(s, { balance: 1000 });
    const card = await createAccount(s, { type: "CREDIT", balance: 500 });
    const res = await tx({ type: "TRANSFER", accountId: debit.id, transferAccountId: card.id, amount: 200 });
    expect(res.status).toBe(201);
    expect(await balanceOf(card.id)).toBe(300);
    const cat = await prisma.category.findUniqueOrThrow({ where: { id: res.body.categoryId } });
    expect(cat.kind).toBe("INTERNAL");
  });

  it("en otra moneda: convierte con el tipo de cambio", async () => {
    const acc = await createAccount(s, { balance: 1000 });
    const res = await tx({ accountId: acc.id, categoryId: expenseCat, amount: 10, currency: "USD" });
    expect(res.status).toBe(201);
    expectShape(res);
    expect(Number(res.body.amount)).toBe(200);
    expect(res.body.originalCurrency).toBe("USD");
  });

  it("en otra moneda con el monto cobrado en la cuenta", async () => {
    const acc = await createAccount(s, { balance: 1000 });
    const res = await tx({
      accountId: acc.id,
      categoryId: expenseCat,
      amount: 10,
      currency: "USD",
      accountAmount: 210,
    });
    expect(res.status).toBe(201);
    expect(Number(res.body.amount)).toBe(210);
  });

  it("MSI en tarjeta de crédito", async () => {
    const card = await createAccount(s, { type: "CREDIT", balance: 0 });
    const res = await tx({
      accountId: card.id,
      categoryId: expenseCat,
      amount: 1200,
      isMsi: true,
      msiInstallments: 3,
    });
    expect(res.status).toBe(201);
    expectShape(res);
  });

  it.each([
    [
      "MSI en una cuenta de débito",
      async () => ({ accountId: (await createAccount(s)).id, isMsi: true, msiInstallments: 3 }),
      "MSI solo aplica a gastos en tarjetas de crédito",
    ],
    [
      "transferencia sin cuenta destino",
      async () => ({ type: "TRANSFER", accountId: (await createAccount(s)).id }),
      "Cuenta destino requerida",
    ],
    [
      "transferencia a la misma cuenta",
      async () => {
        const id = (await createAccount(s)).id;
        return { type: "TRANSFER", accountId: id, transferAccountId: id };
      },
      "Las cuentas deben ser distintas",
    ],
    [
      "transferencia entre monedas distintas",
      async () => ({
        type: "TRANSFER",
        accountId: (await createAccount(s)).id,
        transferAccountId: (await createAccount(s, { currency: "USD" })).id,
      }),
      "No se puede transferir entre cuentas en MXN y USD",
    ],
    [
      "una categoría principal",
      async () => ({
        accountId: (await createAccount(s)).id,
        categoryId: (await subcategory(s.user.id)).parentId,
      }),
      "Elige una subcategoría",
    ],
    [
      "transferencia en otra moneda",
      async () => ({
        type: "TRANSFER",
        accountId: (await createAccount(s)).id,
        transferAccountId: (await createAccount(s)).id,
        currency: "USD",
      }),
      "El monto debe ir en MXN, la moneda de la cuenta",
    ],
  ])("400: %s", async (_name, build, error) => {
    const res = await tx(await build());
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error });
  });

  it("400 con datos inválidos, con el detalle", async () => {
    const res = await tx({ amount: -5 });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Datos inválidos");
    expect(res.body.details).toBeTypeOf("object");
  });

  it("404 con la cuenta, la categoría o la suscripción de otro usuario", async () => {
    const other = await newSession();
    const theirAccount = await createAccount(other);
    const mine = await createAccount(s);
    expect((await tx({ accountId: theirAccount.id })).body).toEqual({ error: "Cuenta no encontrada" });
    expect(
      (await tx({ type: "TRANSFER", accountId: mine.id, transferAccountId: theirAccount.id })).body
    ).toEqual({ error: "Cuenta destino no encontrada" });
    const theirCat = await subcategory(other.user.id);
    const res = await tx({ accountId: mine.id, categoryId: theirCat.id });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Categoría no encontrada" });
    const sub = await tx({ accountId: mine.id, subscriptionId: "no-existe" });
    expect(sub.status).toBe(404);
    expect(sub.body).toEqual({ error: "Suscripción no encontrada" });
  });
});

describe("GET /api/transactions", () => {
  it("lista los movimientos con filtros", async () => {
    const acc = await createAccount(s, { balance: 0 });
    await tx({ accountId: acc.id, categoryId: expenseCat, description: "Filtrable" });
    const res = await s.call(`/api/transactions?accountId=${acc.id}`);
    expect(res.status).toBe(200);
    expectShape(res);

    const byType = await s.call(`/api/transactions?accountId=${acc.id}&type=EXPENSE&from=2000-01-01&to=2100-12-31`);
    expect(byType.status).toBe(200);
  });

  it.each(["from=ayer", "to=2024-13-45", "type=OTRO"])("400 con un filtro mal formado: %s", async (q) => {
    const res = await s.call(`/api/transactions?${q}`);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Filtros inválidos" });
  });
});

describe("GET /api/transactions/form-options", () => {
  it("lo que necesita el formulario", async () => {
    await createAccount(s);
    const res = await s.call("/api/transactions/form-options");
    expect(res.status).toBe(200);
    expectShape(res);
  });
});

describe("PATCH /api/transactions/:id", () => {
  it("cambiar el monto ajusta el balance", async () => {
    const acc = await createAccount(s, { balance: 1000 });
    const created = (await tx({ accountId: acc.id, categoryId: expenseCat, amount: 100 })).body;
    const res = await s.call(`/api/transactions/${created.id}`, {
      method: "PATCH",
      json: { amount: 300, description: "Editado" },
    });
    expect(res.status).toBe(200);
    expectShape(res);
    expect(res.body.description).toBe("Editado");
    expect(await balanceOf(acc.id)).toBe(700);
  });

  it("cambiar de cuenta mueve el efecto", async () => {
    const a = await createAccount(s, { balance: 1000 });
    const b = await createAccount(s, { balance: 1000 });
    const created = (await tx({ accountId: a.id, categoryId: expenseCat, amount: 100 })).body;
    await s.call(`/api/transactions/${created.id}`, { method: "PATCH", json: { accountId: b.id } });
    expect(await balanceOf(a.id)).toBe(1000);
    expect(await balanceOf(b.id)).toBe(900);
  });

  it("400 en un MSI", async () => {
    const card = await createAccount(s, { type: "CREDIT", balance: 0 });
    await tx({ accountId: card.id, categoryId: expenseCat, amount: 300, isMsi: true, msiInstallments: 3 });
    const msi = await prisma.transaction.findFirstOrThrow({ where: { accountId: card.id, isMsi: true } });
    const res = await s.call(`/api/transactions/${msi.id}`, { method: "PATCH", json: { amount: 1 } });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: "Las transacciones MSI no se pueden editar. Elimínalas y crea nuevas.",
    });
  });

  it("400 con datos inválidos y 404 con el de otro usuario", async () => {
    const acc = await createAccount(s);
    const created = (await tx({ accountId: acc.id, categoryId: expenseCat })).body;
    const bad = await s.call(`/api/transactions/${created.id}`, { method: "PATCH", json: { amount: 0 } });
    expect(bad.status).toBe(400);

    const other = await newSession();
    const res = await other.call(`/api/transactions/${created.id}`, {
      method: "PATCH",
      json: { amount: 1 },
    });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "No encontrado" });
  });
});

describe("DELETE /api/transactions/:id", () => {
  it("revierte el balance", async () => {
    const acc = await createAccount(s, { balance: 1000 });
    const created = (await tx({ accountId: acc.id, categoryId: expenseCat, amount: 100 })).body;
    const res = await s.call(`/api/transactions/${created.id}`, { method: "DELETE" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(await balanceOf(acc.id)).toBe(1000);
  });

  it("un MSI padre borra sus mensualidades", async () => {
    const card = await createAccount(s, { type: "CREDIT", balance: 0 });
    await tx({ accountId: card.id, categoryId: expenseCat, amount: 300, isMsi: true, msiInstallments: 3 });
    const parent = await prisma.transaction.findFirstOrThrow({
      where: { accountId: card.id, isMsi: true, msiParentId: null },
    });
    const res = await s.call(`/api/transactions/${parent.id}`, { method: "DELETE" });
    expect(res.status).toBe(200);
    expect(await prisma.transaction.count({ where: { accountId: card.id, isMsi: true } })).toBe(0);
  });

  it("404 con el de otro usuario", async () => {
    const acc = await createAccount(s);
    const created = (await tx({ accountId: acc.id, categoryId: expenseCat })).body;
    const other = await newSession();
    const res = await other.call(`/api/transactions/${created.id}`, { method: "DELETE" });
    expect(res.status).toBe(404);
  });
});

describe("adjuntos", () => {
  async function upload(transactionId: string, files: { name: string; data: Uint8Array }[]) {
    const form = new FormData();
    for (const f of files) form.append("files", new Blob([f.data as BlobPart]), f.name);
    return s.call(`/api/transactions/${transactionId}/attachments`, { method: "POST", body: form });
  }

  it("subir, listar, descargar y borrar", async () => {
    const acc = await createAccount(s);
    const created = (await tx({ accountId: acc.id, categoryId: expenseCat })).body;

    const up = await upload(created.id, [{ name: "recibo.pdf", data: PDF }]);
    expect(up.status).toBe(201);
    expectShape(up, "subida");

    const list = await s.call(`/api/transactions/${created.id}/attachments`);
    expect(list.status).toBe(200);
    expectShape(list, "lista");
    const id = list.body[0].id;

    const file = await s.call(`/api/attachments/${id}`);
    expect(file.status).toBe(200);
    expect(file.headers.get("content-type")).toBe("application/pdf");
    expect(file.headers.get("content-disposition")).toBe("inline; filename*=UTF-8''recibo.pdf");
    expect(file.headers.get("x-content-type-options")).toBe("nosniff");
    expect(file.headers.get("content-security-policy")).toBe(
      "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox"
    );
    expect(file.headers.get("cache-control")).toBe("private, no-store");
    expect(file.headers.get("cross-origin-resource-policy")).toBe("same-origin");
    expect(Buffer.from(file.bytes).equals(Buffer.from(PDF))).toBe(true);

    const download = await s.call(`/api/attachments/${id}?download=1`);
    expect(download.headers.get("content-disposition")).toMatch(/^attachment; /);

    const other = await newSession();
    expect((await other.call(`/api/attachments/${id}`)).status).toBe(404);

    const del = await s.call(`/api/attachments/${id}`, { method: "DELETE" });
    expect(del.status).toBe(200);
    expect(del.body).toEqual({ ok: true });
    const gone = await s.call(`/api/attachments/${id}`);
    expect(gone.status).toBe(404);
    expect(gone.body).toEqual({ error: "Adjunto no encontrado" });
  });

  it("415 con un tipo de archivo no permitido", async () => {
    const acc = await createAccount(s);
    const created = (await tx({ accountId: acc.id, categoryId: expenseCat })).body;
    const res = await upload(created.id, [{ name: "nota.txt", data: new TextEncoder().encode("hola") }]);
    expect(res.status).toBe(415);
    expect(res.body).toEqual({ error: "Solo se aceptan imágenes (JPEG, PNG, WebP) y PDF" });
  });

  it("400 sin archivos o sin multipart", async () => {
    const acc = await createAccount(s);
    const created = (await tx({ accountId: acc.id, categoryId: expenseCat })).body;
    const empty = await upload(created.id, []);
    expect(empty.status).toBe(400);
    expect(empty.body).toEqual({ error: "No se recibió ningún archivo" });
    const json = await s.call(`/api/transactions/${created.id}/attachments`, { json: {} });
    expect(json.status).toBe(400);
    expect(json.body).toEqual({ error: "Envía los archivos como multipart/form-data" });
  });

  it("404 en un movimiento de otro usuario", async () => {
    const other = await newSession();
    const acc = await createAccount(other);
    const theirs = (
      await other.call("/api/transactions", {
        json: { type: "INCOME", amount: 1, date: today(), description: "x", accountId: acc.id },
      })
    ).body;
    const res = await upload(theirs.id, [{ name: "recibo.pdf", data: PDF }]);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Movimiento no encontrado" });
    const list = await s.call(`/api/transactions/${theirs.id}/attachments`);
    expect(list.status).toBe(200);
    expect(list.body).toEqual([]);
  });
});

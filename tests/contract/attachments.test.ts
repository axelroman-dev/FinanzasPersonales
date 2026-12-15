import { beforeAll, describe, expect, it } from "vitest";
import { api, del, get } from "./helpers/http";
import {
  createAccount,
  createTransaction,
  loggedInUser,
  tinyPdf,
  type LoggedIn,
} from "./helpers/fixtures";
import { attachment } from "./helpers/schemas";

/** Adjuntos (multipart, cifrados en disco): el servidor de prueba tiene ATTACHMENTS_KEY */

let user: LoggedIn;
let txId: string;
beforeAll(async () => {
  user = await loggedInUser({ categories: false });
  const accountId = await createAccount(user.session);
  txId = await createTransaction(user.session, { accountId });
});

function upload(transactionId: string, files: [Blob, string][], session = user.session) {
  const form = new FormData();
  for (const [blob, name] of files) form.append("files", blob, name);
  return api("POST", `/api/transactions/${transactionId}/attachments`, { session, form });
}

describe("POST /api/transactions/:id/attachments", () => {
  it("sube un PDF (201) y lo devuelve en la lista", async () => {
    const res = await upload(txId, [[tinyPdf(), "recibo.pdf"]]);
    expect(res.status).toBe(201);
    const saved = attachment.array().parse(res.body);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ originalName: "recibo.pdf", mimeType: "application/pdf" });

    const list = await get(`/api/transactions/${txId}/attachments`, { session: user.session });
    expect(list.status).toBe(200);
    expect(attachment.array().parse(list.body).map((a) => a.id)).toContain(saved[0].id);

    const txs = await get("/api/transactions", { session: user.session });
    expect(txs.body.find((t: { id: string }) => t.id === txId).attachmentCount).toBeGreaterThan(0);
  });

  it("sin archivos → 400; con otro formato que no es multipart → 400", async () => {
    const empty = await api("POST", `/api/transactions/${txId}/attachments`, {
      session: user.session,
      form: new FormData(),
    });
    expect(empty.status).toBe(400);

    const json = await api("POST", `/api/transactions/${txId}/attachments`, {
      session: user.session,
      json: { files: [] },
    });
    expect(json.status).toBe(400);
    expect(json.body).toEqual({ error: "Envía los archivos como multipart/form-data" });
  });

  it("un tipo no permitido → 415", async () => {
    const res = await upload(txId, [[new Blob(["hola"], { type: "text/plain" }), "nota.txt"]]);
    expect(res.status).toBe(415);
    expect(res.body).toEqual({ error: "Solo se aceptan imágenes (JPEG, PNG, WebP) y PDF" });
  });

  it("a un movimiento ajeno o inexistente → 404", async () => {
    const other = await loggedInUser({ categories: false });
    const res = await upload(txId, [[tinyPdf(), "x.pdf"]], other.session);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Movimiento no encontrado" });
  });
});

describe("GET /api/attachments/:id", () => {
  it("descarga el archivo descifrado con encabezados seguros", async () => {
    const up = await upload(txId, [[tinyPdf(), "factura marzo.pdf"]]);
    const id = up.body[0].id;

    const res = await get(`/api/attachments/${id}`, { session: user.session });
    expect(res.status).toBe(200);
    expect(new TextDecoder().decode(res.bytes)).toMatch(/^%PDF-/);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toBe("inline; filename*=UTF-8''factura%20marzo.pdf");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-security-policy")).toContain("sandbox");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("cross-origin-resource-policy")).toBe("same-origin");

    const download = await get(`/api/attachments/${id}?download=1`, { session: user.session });
    expect(download.headers.get("content-disposition")).toMatch(/^attachment; /);
  });

  it("de otro usuario → 404", async () => {
    const up = await upload(txId, [[tinyPdf(), "privado.pdf"]]);
    const other = await loggedInUser({ categories: false });
    const res = await get(`/api/attachments/${up.body[0].id}`, { session: other.session });
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Adjunto no encontrado" });

    const list = await get(`/api/transactions/${txId}/attachments`, { session: other.session });
    expect(list.body).toEqual([]);
  });
});

describe("DELETE /api/attachments/:id", () => {
  it("lo borra; después ya no existe", async () => {
    const up = await upload(txId, [[tinyPdf(), "borrar.pdf"]]);
    const id = up.body[0].id;
    const res = await del(`/api/attachments/${id}`, { session: user.session });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect((await get(`/api/attachments/${id}`, { session: user.session })).status).toBe(404);
    expect((await del(`/api/attachments/${id}`, { session: user.session })).status).toBe(404);
  });
});

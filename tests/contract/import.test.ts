import { describe, expect, it } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { api, get, patch, post, type Session } from "./helpers/http";
import { createAccount, createTransaction, loggedInUser, systemAdminSession } from "./helpers/fixtures";
import { importPreview } from "./helpers/schemas";

/** Respaldo de un usuario: exportar y volver a importar */
async function backupOf(session: Session) {
  const res = await get("/api/profile/export", { session });
  return { zip: res.bytes, json: JSON.parse(strFromU8(unzipSync(res.bytes)["datos.json"])) };
}

describe("POST /api/import (JSON)", () => {
  it("preview y apply de un respaldo propio en otra cuenta", async () => {
    const source = await loggedInUser();
    const accountId = await createAccount(source.session, { name: "Respaldada", balance: 100 });
    await createTransaction(source.session, { accountId, description: "Respaldado" });
    const { json } = await backupOf(source.session);

    const target = await loggedInUser({ categories: false });
    const preview = await post("/api/import?mode=preview", { json }, { session: target.session });
    expect(preview.status).toBe(200);
    const body = importPreview.parse(preview.body);
    expect(body).toMatchObject({ scope: "user", totalAccounts: 1, totalTransactions: 2, errors: [] });

    const apply = await post("/api/import?mode=apply", { json, strategy: "create" }, { session: target.session });
    expect(apply.status).toBe(200);
    expect(apply.body.ok).toBe(true);
    const accounts = await get("/api/accounts", { session: target.session });
    expect(accounts.body.map((a: { name: string }) => a.name)).toEqual(["Respaldada"]);
    expect(accounts.body[0].balance).toBe(0);

    // Volver a previsualizar detecta los duplicados
    const again = await post("/api/import?mode=preview", { json }, { session: target.session });
    expect(again.body.duplicates.accounts.length).toBe(1);
  });

  it("las categorías ocultas siguen ocultas; un respaldo anterior no cambia nada", async () => {
    const source = await loggedInUser();
    const tree = await get("/api/categories", { session: source.session });
    await patch(`/api/categories/${tree.body[0].id}`, { hidden: true }, { session: source.session });
    const { json } = await backupOf(source.session);

    const target = await loggedInUser({ categories: false });
    const hidden = async () =>
      (await get("/api/categories", { session: target.session })).body
        .filter((c: { hidden: boolean }) => c.hidden)
        .map((c: { name: string }) => c.name);
    await post("/api/import?mode=apply", { json, strategy: "create" }, { session: target.session });
    expect(await hidden()).toEqual([tree.body[0].name]);

    for (const c of json.data.categories) delete c.hidden;
    const old = await post("/api/import?mode=apply", { json, strategy: "overwrite" }, { session: target.session });
    expect(old.status).toBe(200);
    expect(await hidden()).toEqual([tree.body[0].name]);
  });

  it("una versión no soportada sale en errors", async () => {
    const user = await loggedInUser({ categories: false });
    const res = await post(
      "/api/import?mode=preview",
      { json: { version: "99", data: { accounts: [], transactions: [], subscriptions: [], categories: [] } } },
      { session: user.session }
    );
    expect(res.status).toBe(200);
    expect(res.body.errors).toEqual(["Versión no soportada: 99"]);
  });

  it("errores: sin json, modo inválido, estrategia inválida", async () => {
    const user = await loggedInUser({ categories: false });
    const { json } = await backupOf(user.session);

    const noJson = await post("/api/import?mode=preview", {}, { session: user.session });
    expect(noJson.status).toBe(400);
    expect(noJson.body).toEqual({ error: "JSON inválido" });

    const mode = await post("/api/import?mode=otro", { json }, { session: user.session });
    expect(mode.status).toBe(400);
    expect(mode.body).toEqual({ error: "Modo inválido" });

    const strategy = await post("/api/import?mode=apply", { json, strategy: "borrar" }, { session: user.session });
    expect(strategy.status).toBe(400);
    expect(strategy.body).toEqual({ error: "Estrategia inválida" });
  });

  it("un respaldo global solo lo importa un admin (403)", async () => {
    const user = await loggedInUser({ categories: false });
    const res = await post("/api/import?mode=preview", { json: { scope: "global", users: [] } }, { session: user.session });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "No autorizado" });

    const admin = await systemAdminSession();
    const ok = await post("/api/import?mode=preview", { json: { scope: "global", users: [] }, isGlobal: true }, { session: admin });
    expect(ok.status).toBe(200);
    expect(importPreview.parse(ok.body).scope).toBe("global");
  });
});

describe("POST /api/import (multipart, con el zip)", () => {
  it("apply con el archivo de respaldo", async () => {
    const source = await loggedInUser();
    await createAccount(source.session, { name: "Desde zip", balance: 50 });
    const { zip } = await backupOf(source.session);

    const target = await loggedInUser({ categories: false });
    const form = new FormData();
    form.append("file", new Blob([zip], { type: "application/zip" }), "respaldo.zip");
    form.append("strategy", "create");
    const res = await api("POST", "/api/import?mode=apply", { session: target.session, form });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    const accounts = await get("/api/accounts", { session: target.session });
    expect(accounts.body.map((a: { name: string }) => a.name)).toEqual(["Desde zip"]);
  });

  it("sin archivo o con uno inválido → 400", async () => {
    const user = await loggedInUser({ categories: false });
    const empty = new FormData();
    empty.append("strategy", "create");
    const noFile = await api("POST", "/api/import?mode=apply", { session: user.session, form: empty });
    expect(noFile.status).toBe(400);
    expect(noFile.body).toEqual({ error: "Falta el archivo" });

    const bad = new FormData();
    bad.append("file", new Blob(["no es un respaldo"]), "x.zip");
    const invalid = await api("POST", "/api/import?mode=apply", { session: user.session, form: bad });
    expect(invalid.status).toBe(400);
    expect(invalid.body).toEqual({ error: "Archivo de respaldo inválido" });
  });
});

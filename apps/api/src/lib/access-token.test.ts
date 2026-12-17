import { describe, expect, it } from "vitest";
import { ACCESS_TOKEN_TTL_S, bearerToken, signAccessToken, verifyAccessToken } from "./access-token";

const env = { NEXTAUTH_SECRET: "secreto-de-prueba-con-largo-suficiente" };
const claims = {
  userId: "u1",
  role: "USER" as const,
  mustChangePassword: false,
  authAt: 1_700_000_000_000,
};

describe("access token", () => {
  it("firma y verifica los mismos datos", async () => {
    const now = Date.now();
    const token = await signAccessToken(claims, now, env);
    expect(await verifyAccessToken(token, now, env)).toEqual(claims);
  });

  it("vence a los 15 minutos", async () => {
    const now = Date.now();
    const token = await signAccessToken(claims, now, env);
    expect(await verifyAccessToken(token, now + (ACCESS_TOKEN_TTL_S - 5) * 1000, env)).not.toBeNull();
    expect(await verifyAccessToken(token, now + (ACCESS_TOKEN_TTL_S + 5) * 1000, env)).toBeNull();
  });

  it("rechaza tokens firmados con otro secreto o alterados", async () => {
    const now = Date.now();
    const token = await signAccessToken(claims, now, env);
    expect(await verifyAccessToken(token, now, { NEXTAUTH_SECRET: "otro-secreto-distinto-largo" })).toBeNull();
    const [h, p, s] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, "base64url").toString()), role: "ADMIN" })).toString("base64url");
    expect(await verifyAccessToken(`${h}.${forged}.${s}`, now, env)).toBeNull();
    expect(await verifyAccessToken("no-es-un-jwt", now, env)).toBeNull();
  });
});

describe("bearerToken", () => {
  it("lee el token del encabezado", () => {
    expect(bearerToken(new Headers({ Authorization: "Bearer abc.def.ghi" }))).toBe("abc.def.ghi");
    expect(bearerToken(new Headers({ authorization: "bearer xyz" }))).toBe("xyz");
  });

  it("ignora otros esquemas o encabezados vacíos", () => {
    expect(bearerToken(new Headers({ Authorization: "Basic abc" }))).toBeNull();
    expect(bearerToken(new Headers())).toBeNull();
  });
});

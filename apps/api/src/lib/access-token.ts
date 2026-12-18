import { jwtVerify, SignJWT } from "jose";
import { authSecret } from "@finanzas/api/lib/env";

/**
 * Access token de las apps nativas (Tauri): un JWT corto que va en
 * `Authorization: Bearer`. Solo usa `jose`, así que sirve también en el proxy.
 * Se renueva con un refresh token (ver src/lib/refresh-tokens.ts).
 */

export const ACCESS_TOKEN_TTL_S = 15 * 60;
const ISSUER = "finanzas";
const AUDIENCE = "finanzas-api";

export type AccessClaims = {
  userId: string;
  role: "USER" | "ADMIN";
  mustChangePassword: boolean;
  /** Cuándo se inició la sesión (ms): deja de valer si la contraseña cambia después */
  authAt: number;
};

function secret(env: Record<string, string | undefined> = process.env): Uint8Array {
  const value = authSecret(env);
  if (!value) throw new Error("Falta AUTH_SECRET para firmar los tokens");
  return new TextEncoder().encode(value);
}

export async function signAccessToken(
  claims: AccessClaims,
  now: number = Date.now(),
  env?: Record<string, string | undefined>
): Promise<string> {
  const iat = Math.floor(now / 1000);
  return new SignJWT({
    role: claims.role,
    mcp: claims.mustChangePassword,
    authAt: claims.authAt,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(claims.userId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt(iat)
    .setExpirationTime(iat + ACCESS_TOKEN_TTL_S)
    .sign(secret(env));
}

/** Datos del token, o null si no es válido, está vencido o no es nuestro */
export async function verifyAccessToken(
  token: string,
  now: number = Date.now(),
  env?: Record<string, string | undefined>
): Promise<AccessClaims | null> {
  try {
    const { payload } = await jwtVerify(token, secret(env), {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ["HS256"],
      currentDate: new Date(now),
    });
    if (
      typeof payload.sub !== "string" ||
      (payload.role !== "USER" && payload.role !== "ADMIN") ||
      typeof payload.authAt !== "number"
    ) {
      return null;
    }
    return {
      userId: payload.sub,
      role: payload.role,
      mustChangePassword: payload.mcp === true,
      authAt: payload.authAt,
    };
  } catch {
    return null;
  }
}

/** El token de `Authorization: Bearer <token>`, si viene */
export function bearerToken(headers: Headers): string | null {
  const value = headers.get("authorization");
  const match = value?.match(/^Bearer\s+(\S+)$/i);
  return match ? match[1] : null;
}

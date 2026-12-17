import { randomUUID } from "crypto";
import type { User } from "@prisma/client";
import { prisma } from "@finanzas/api/lib/db";
import { generateToken, hashToken } from "@finanzas/api/lib/auth-tokens";
import { ACCESS_TOKEN_TTL_S, signAccessToken } from "@finanzas/api/lib/access-token";

/**
 * Sesiones de las apps nativas: un access token corto (ver access-token.ts)
 * y un refresh token de un solo uso que se cambia por un par nuevo.
 */

export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export type TokenPair = {
  accessToken: string;
  /** Segundos que vale el access token */
  expiresIn: number;
  refreshToken: string;
};

type SessionUser = Pick<User, "id" | "role" | "mustChangePassword">;

async function issuePair(
  user: SessionUser,
  familyId: string,
  authAt: Date,
  userAgent: string | null,
  now: Date
): Promise<TokenPair> {
  const refreshToken = generateToken();
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      familyId,
      tokenHash: hashToken(refreshToken),
      authAt,
      expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_MS),
      userAgent: userAgent?.slice(0, 200) ?? null,
    },
  });
  const accessToken = await signAccessToken(
    {
      userId: user.id,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
      authAt: authAt.getTime(),
    },
    now.getTime()
  );
  return { accessToken, expiresIn: ACCESS_TOKEN_TTL_S, refreshToken };
}

/** Inicio de sesión: abre una familia nueva */
export function startTokenSession(
  user: SessionUser,
  userAgent: string | null,
  now: Date = new Date()
): Promise<TokenPair> {
  return issuePair(user, randomUUID(), now, userAgent, now);
}

/** Por qué no se pudo renovar (para pruebas y registros; al cliente le basta el 401) */
export type RefreshFailure = "unknown" | "reused" | "expired" | "user";

/**
 * Cambia un refresh token por un par nuevo. Si el token ya se había usado
 * (alguien lo copió) se anula toda la familia: el dueño tendrá que volver a
 * iniciar sesión, pero el que lo copió también pierde el acceso.
 */
export async function rotateRefreshToken(
  token: string,
  userAgent: string | null,
  now: Date = new Date()
): Promise<{ ok: true; pair: TokenPair } | { ok: false; reason: RefreshFailure }> {
  const row = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      user: {
        select: { id: true, role: true, mustChangePassword: true, isActive: true, passwordChangedAt: true },
      },
    },
  });
  if (!row) return { ok: false, reason: "unknown" };

  if (row.revokedAt) {
    await revokeFamily(row.familyId, now);
    return { ok: false, reason: "reused" };
  }
  if (row.expiresAt <= now) return { ok: false, reason: "expired" };

  const { user } = row;
  const passwordChangedAfter = user.passwordChangedAt && user.passwordChangedAt > row.authAt;
  if (!user.isActive || passwordChangedAfter) {
    await revokeFamily(row.familyId, now);
    return { ok: false, reason: "user" };
  }

  // Marcarlo usado solo si nadie lo usó al mismo tiempo (dos refresh a la vez)
  const { count } = await prisma.refreshToken.updateMany({
    where: { id: row.id, revokedAt: null },
    data: { revokedAt: now },
  });
  if (count === 0) {
    await revokeFamily(row.familyId, now);
    return { ok: false, reason: "reused" };
  }
  const pair = await issuePair(user, row.familyId, row.authAt, userAgent, now);
  return { ok: true, pair };
}

/** Cierre de sesión: anula la familia del token (si existe) */
export async function revokeRefreshToken(token: string, now: Date = new Date()): Promise<void> {
  const row = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { familyId: true },
  });
  if (row) await revokeFamily(row.familyId, now);
}

async function revokeFamily(familyId: string, now: Date): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { familyId, revokedAt: null },
    data: { revokedAt: now },
  });
}

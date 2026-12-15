import { cache } from "react";
import { auth } from "@/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { bearerToken, verifyAccessToken } from "@/lib/access-token";
import { prisma } from "@/lib/db";

/**
 * Ruta que cierra la sesión (borra la cookie del JWT) y manda a /login.
 * Se usa cuando la sesión es válida pero el usuario ya no puede entrar.
 */
export const SESSION_EXPIRED_PATH = "/session-expired";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: "USER" | "ADMIN";
  mustChangePassword: boolean;
  primaryCurrency: string;
  secondaryCurrencies: string[];
  ratesProvider: string;
  ratesProviderUrl: string | null;
  manualRates: unknown;
  manualRatesAt: Date | null;
  /** null = aún no pasa por la configuración inicial */
  onboardedAt: Date | null;
};

/** Quién hace la solicitud, según la cookie de NextAuth o el token Bearer */
type Identity = {
  id: string;
  authAt: number | undefined;
  /** Solo la cookie los trae; con Bearer se leen de la DB */
  name?: string;
  email?: string;
  mustChangePassword?: boolean;
};

async function currentIdentity(requestHeaders: Headers): Promise<Identity | null> {
  // Apps nativas (Tauri): Authorization: Bearer <access token>
  const token = bearerToken(requestHeaders);
  if (token) {
    const claims = await verifyAccessToken(token);
    return claims ? { id: claims.userId, authAt: claims.authAt } : null;
  }
  // Web: la cookie del JWT de NextAuth. auth() la lee de la petición en curso
  // (next/headers); mientras Hono viva dentro de Next es la misma petición.
  // Se va con NextAuth en la fase 3 del plan de migración.
  const session = await auth();
  if (!session?.user) return null;
  const u = session.user;
  return {
    id: u.id,
    authAt: u.authAt,
    name: u.name ?? undefined,
    email: u.email ?? undefined,
    mustChangePassword: u.mustChangePassword ?? false,
  };
}

/**
 * Usuario de la sesión actual (cookie de la web o token Bearer de las apps),
 * o null si no hay sesión, si el usuario fue desactivado/eliminado o si su
 * contraseña cambió después de iniciar sesión (así un cambio o
 * restablecimiento cierra las sesiones de otros dispositivos). Los tokens no
 * se invalidan solos, así que `isActive`, `role` y `passwordChangedAt` se
 * leen de la DB en cada request.
 *
 * No memoriza: el que llama decide (`getCurrentUser` con `cache` de React en
 * las rutas de Next; un memo en el contexto de la petición en Hono).
 */
export async function userFromHeaders(requestHeaders: Headers): Promise<SessionUser | null> {
  const identity = await currentIdentity(requestHeaders);
  if (!identity) return null;

  const dbUser = await prisma.user.findUnique({
    where: { id: identity.id },
    select: {
      name: true,
      email: true,
      mustChangePassword: true,
      isActive: true,
      role: true,
      passwordChangedAt: true,
      primaryCurrency: true,
      secondaryCurrencies: true,
      ratesProvider: true,
      ratesProviderUrl: true,
      manualRates: true,
      manualRatesAt: true,
      onboardedAt: true,
    },
  });
  if (!dbUser || !dbUser.isActive) return null;
  // Sesiones de antes de este cambio no traen authAt: cuentan como antiguas
  if (dbUser.passwordChangedAt && (identity.authAt ?? 0) < dbUser.passwordChangedAt.getTime()) {
    return null;
  }

  return {
    id: identity.id,
    email: identity.email ?? dbUser.email,
    name: identity.name ?? dbUser.name,
    role: dbUser.role,
    mustChangePassword: identity.mustChangePassword ?? dbUser.mustChangePassword,
    primaryCurrency: dbUser.primaryCurrency,
    secondaryCurrencies: dbUser.secondaryCurrencies,
    ratesProvider: dbUser.ratesProvider,
    ratesProviderUrl: dbUser.ratesProviderUrl,
    manualRates: dbUser.manualRates,
    manualRatesAt: dbUser.manualRatesAt,
    onboardedAt: dbUser.onboardedAt,
  };
}

/**
 * Usuario de la sesión de la petición en curso (rutas de Next). `cache` evita
 * repetir la consulta dentro del mismo request.
 */
export const getCurrentUser = cache(
  async (): Promise<SessionUser | null> => userFromHeaders(await headers())
);

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  // Si hay cookie de sesión pero el usuario ya no es válido, redirigir a /login
  // directo haría un loop (el proxy manda a los logueados de vuelta a "/"),
  // así que primero se cierra la sesión.
  if (!user) redirect(SESSION_EXPIRED_PATH);
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "ADMIN") redirect("/");
  return user;
}
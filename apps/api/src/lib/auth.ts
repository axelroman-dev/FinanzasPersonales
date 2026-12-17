import { bearerToken, verifyAccessToken } from "@finanzas/api/lib/access-token";
import { prisma } from "@finanzas/api/lib/db";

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

/**
 * Usuario de la sesión (el token Bearer de `Authorization`, igual en la web
 * que en las apps nativas), o null si no hay sesión, si el usuario fue
 * desactivado/eliminado o si su contraseña cambió después de iniciar sesión
 * (así un cambio o restablecimiento cierra las sesiones de otros
 * dispositivos). Los tokens no
 * se invalidan solos, así que `isActive`, `role` y `passwordChangedAt` se
 * leen de la DB en cada request.
 *
 * No memoriza: Hono la guarda en el contexto de la petición (ver
 * src/server/middleware/session.ts).
 */
export async function userFromHeaders(requestHeaders: Headers): Promise<SessionUser | null> {
  const token = bearerToken(requestHeaders);
  const claims = token ? await verifyAccessToken(token) : null;
  if (!claims) return null;

  const dbUser = await prisma.user.findUnique({
    where: { id: claims.userId },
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
  if (dbUser.passwordChangedAt && claims.authAt < dbUser.passwordChangedAt.getTime()) {
    return null;
  }

  return {
    id: claims.userId,
    email: dbUser.email,
    name: dbUser.name,
    role: dbUser.role,
    mustChangePassword: dbUser.mustChangePassword,
    primaryCurrency: dbUser.primaryCurrency,
    secondaryCurrencies: dbUser.secondaryCurrencies,
    ratesProvider: dbUser.ratesProvider,
    ratesProviderUrl: dbUser.ratesProviderUrl,
    manualRates: dbUser.manualRates,
    manualRatesAt: dbUser.manualRatesAt,
    onboardedAt: dbUser.onboardedAt,
  };
}

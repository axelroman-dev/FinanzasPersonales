"use client";

import { ConfirmProvider } from "./confirm-dialog";
// Conecta la sesión por token en las apps nativas (sin efecto en la web)
import "@/lib/session";

/**
 * Proveedores de la app. No usa el SessionProvider de NextAuth: la sesión se
 * lee de /api/me, igual en la web que en las apps nativas.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  return <ConfirmProvider>{children}</ConfirmProvider>;
}

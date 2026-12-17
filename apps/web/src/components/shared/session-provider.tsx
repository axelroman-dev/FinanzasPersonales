"use client";

import { ConfirmProvider } from "./confirm-dialog";
// Conecta la sesión por token (web y apps nativas)
import "@finanzas/client/session";

/**
 * Proveedores de la app. La sesión se lee de /api/me, igual en la web que en
 * las apps nativas.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  return <ConfirmProvider>{children}</ConfirmProvider>;
}

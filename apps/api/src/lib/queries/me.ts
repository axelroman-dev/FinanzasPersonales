import type { SessionUser } from "@finanzas/api/lib/auth";
import { allowedCurrencies } from "@finanzas/shared/currencies";
import { isSystemAdmin } from "@finanzas/api/lib/system-admin";

/** Lo que el cliente necesita saber del usuario de la sesión */
export type MeDTO = {
  id: string;
  name: string;
  email: string;
  role: "USER" | "ADMIN";
  /** Administrador del sistema (su contraseña viene del .env) */
  isSystem: boolean;
  mustChangePassword: boolean;
  primaryCurrency: string;
  /** Sus monedas, la principal primero (ver Mi perfil) */
  currencies: string[];
  onboarded: boolean;
};

export function toMe(user: SessionUser): MeDTO {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isSystem: isSystemAdmin(user),
    mustChangePassword: user.mustChangePassword,
    primaryCurrency: user.primaryCurrency,
    currencies: allowedCurrencies(user),
    onboarded: user.onboardedAt !== null,
  };
}

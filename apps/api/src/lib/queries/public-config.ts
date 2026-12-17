import { getRegistrationConfig } from "@finanzas/api/lib/admin";
import { mailEnabled } from "@finanzas/api/lib/mail/config";

export type PublicConfigDTO = {
  /** Se pueden crear cuentas desde /register */
  allowRegistration: boolean;
  /** Hay correo configurado: se puede recuperar la contraseña */
  canResetPassword: boolean;
};

/** Lo que necesitan las páginas sin sesión (login, registro, recuperar) */
export async function getPublicConfig(): Promise<PublicConfigDTO> {
  return { allowRegistration: await getRegistrationConfig(), canResetPassword: mailEnabled() };
}

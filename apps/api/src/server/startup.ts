import { ensureSystemAdmin, getAdminPassword } from "@finanzas/api/lib/system-admin";
import { getAttachmentsKey } from "@finanzas/api/lib/storage/crypto";
import { getMailConfig } from "@finanzas/api/lib/mail/config";
import { verifyMail } from "@finanzas/api/lib/mail/send";
import { serverBanxicoToken } from "@finanzas/api/lib/onboarding";
import { testProvider } from "@finanzas/api/lib/exchange-rates";
import { startSubscriptionScheduler } from "@finanzas/api/lib/subscription-charges";
import { legacyEnvNames } from "@finanzas/api/lib/env";

/**
 * Lo que se hace al arrancar el servidor: crea o sincroniza el admin del
 * sistema con ADMIN_PASSWORD (ver lib/system-admin), revisa la configuración
 * de adjuntos, correo y Banxico, y arranca los cobros automáticos de
 * suscripciones. Lanza un error si la configuración no permite arrancar.
 */
export async function startup(): Promise<void> {
  for (const [old, now] of legacyEnvNames()) {
    console.log(`⚠️  ${old} cambió de nombre: usa ${now} (el nombre viejo seguirá funcionando un tiempo)`);
  }

  // Sin ADMIN_PASSWORD válida no hay forma de entrar: no arrancar
  const password = getAdminPassword();

  // ATTACHMENTS_KEY es opcional (sin ella no hay adjuntos), pero si está mal
  // escrita mejor no arrancar que guardar archivos que no se podrán leer
  if (!getAttachmentsKey()) {
    console.log("ℹ️  Adjuntos desactivados: define ATTACHMENTS_KEY para activarlos");
  }
  try {
    await ensureSystemAdmin(password);
  } catch (error) {
    // Sin DB no se puede verificar; no impedir que el servidor arranque
    console.error("No se pudo preparar el admin del sistema:", error);
  }

  // Correo: solo informa; sin SMTP la app funciona con el correo desactivado
  const mail = getMailConfig();
  if (!mail) {
    console.log("ℹ️  Correo desactivado: define SMTP_HOST (y SMTP_*) para activarlo");
  } else {
    void verifyMail().then((r) =>
      r.ok
        ? console.log(`✉️  Correo listo (${mail.host}:${mail.port})`)
        : console.error(`⚠️  No se pudo conectar al correo (${mail.host}:${mail.port}): ${r.error}`)
    );
  }

  // Banxico: con BANXICO_TOKEN es el proveedor por defecto de las cuentas
  // nuevas; se prueba el token para avisar si no sirve
  if (!serverBanxicoToken()) {
    console.log(
      "ℹ️  Tipo de cambio: Banco Central Europeo por defecto (define BANXICO_TOKEN para usar Banxico)"
    );
  } else {
    void testProvider("BANXICO", "MXN", ["USD"], {}).then((r) =>
      r.ok && r.missing.length === 0
        ? console.log("💱 Tipo de cambio: Banco de México por defecto (BANXICO_TOKEN válido)")
        : console.error(
            `⚠️  BANXICO_TOKEN no funciona: ${r.ok ? "Banxico no devolvió el dólar" : r.error}`
          )
    );
  }

  // Cobros automáticos de suscripciones: al arrancar y cada hora
  startSubscriptionScheduler();
}

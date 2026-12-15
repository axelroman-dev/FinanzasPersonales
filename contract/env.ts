/**
 * Configuración de los tests de contrato. Se lee en vitest.config.ts (para los
 * tests) y en global-setup.ts (para la base de datos y el servidor).
 *
 * - CONTRACT_DATABASE_URL: base de datos que se BORRA y recrea en cada corrida.
 *   Por defecto, una base aparte en el Postgres de desarrollo (npm run db:up).
 * - API_URL: si se define, los tests van contra ese servidor y no se levanta
 *   ninguno (tiene que usar la misma base de datos y las mismas variables).
 * - CONTRACT_SERVER_CMD: comando que levanta el servidor (por defecto, el build
 *   de Next con `next start`; hay que correr `npm run build` antes).
 */

export const CONTRACT_PORT = Number(process.env.CONTRACT_PORT ?? 3999);

export const DATABASE_URL =
  process.env.CONTRACT_DATABASE_URL ??
  "postgresql://finanzas:finanzas@localhost:5433/finanzas_contract?schema=public";

export const API_URL = (process.env.API_URL ?? `http://127.0.0.1:${CONTRACT_PORT}`).replace(
  /\/+$/,
  ""
);

export const ADMIN_PASSWORD = "contract-admin-password";

/** Orígenes permitidos por CORS en el servidor de prueba */
export const CORS_ORIGIN = "http://tauri.localhost";

/** Variables del servidor de prueba: sin correo y sin llamadas a internet */
export function serverEnv(uploadsDir: string): Record<string, string> {
  return {
    DATABASE_URL,
    NEXTAUTH_SECRET: "contract-tests-secret-no-usar-en-produccion",
    NEXTAUTH_URL: API_URL,
    ADMIN_PASSWORD,
    ATTACHMENTS_KEY: Buffer.alloc(32, 7).toString("base64"),
    ATTACHMENTS_DIR: uploadsDir,
    CORS_ORIGINS: CORS_ORIGIN,
    // Vacías a propósito: pisan lo que haya en el .env del proyecto
    SMTP_HOST: "",
    BANXICO_TOKEN: "",
    UPDATE_CHECK: "false",
    NEXT_TELEMETRY_DISABLED: "1",
  };
}

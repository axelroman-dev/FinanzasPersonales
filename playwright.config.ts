import { defineConfig, devices } from "@playwright/test";
import path from "node:path";

/**
 * Tests e2e de la interfaz (tests/e2e): un navegador real contra el servidor
 * de Hono con la interfaz compilada. Prueban los flujos clave tal como los ve
 * el usuario, para que la migración del frontend (docs/plan-migracion-backend.md)
 * no cambie su comportamiento.
 *
 *   npm run build:web    # la interfaz que se prueba
 *   npm run test:e2e     # levanta el servidor solo (o reusa uno en E2E_URL)
 *
 * Las variables que ya estén definidas ganan a las de server.env.
 */
process.loadEnvFile(path.resolve(__dirname, "tests/e2e/server.env"));
const baseURL = process.env.E2E_URL!;

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  // Cada test crea su propio usuario: pueden correr en paralelo
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    locale: "es-MX",
    timezoneId: "America/Mexico_City",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    // 1280 px: el ancho xl, con la barra lateral y las vistas de escritorio
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: "node tests/e2e/server.mjs",
    url: `${baseURL}/api/public/config`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    stdout: "pipe",
  },
});

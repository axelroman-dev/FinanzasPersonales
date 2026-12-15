import { defineConfig } from "vitest/config";
import path from "node:path";

/**
 * Tests de contrato de la API (tests/contract): peticiones HTTP a un servidor
 * corriendo en API_URL. Son la red de seguridad de la migración a Hono (ver
 * docs/plan-migracion-backend.md): deben pasar sin cambios en cada fase.
 *
 *   npm run test:contract:server   # en otra terminal
 *   npm run test:contract
 *
 * Las variables que ya estén definidas ganan a las de server.env (así CI
 * puede apuntar a otro servidor o base de datos).
 */
process.loadEnvFile(path.resolve(import.meta.dirname, "tests/contract/server.env"));

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "src") },
  },
  test: {
    include: ["tests/contract/**/*.test.ts"],
    globalSetup: ["tests/contract/global-setup.ts"],
    // Hay estado global (la configuración de registro, los conteos del admin):
    // un archivo a la vez
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});

import { defineConfig } from "vitest/config";
import path from "node:path";
import { API_URL, DATABASE_URL } from "./env";

/**
 * Tests de contrato de la API: HTTP contra un servidor real. Ver
 * contract/README.md. Se corren con `npm run test:contract`.
 */
export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "../src") },
  },
  test: {
    root: import.meta.dirname,
    include: ["**/*.test.ts"],
    globalSetup: ["./global-setup.ts"],
    // Un solo servidor y una sola base: los archivos no corren en paralelo
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 120_000,
    env: { API_URL, DATABASE_URL, NODE_ENV: "test" },
  },
});

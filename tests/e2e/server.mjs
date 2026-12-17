// Servidor para los tests e2e: el de Hono (apps/api/src/server) con tsx, en
// el puerto de E2E_URL, sirviendo la interfaz ya compilada de E2E_STATIC_DIR
// (por defecto la de Next: npm run build:web). Así los mismos tests sirven
// para comparar otra interfaz: E2E_STATIC_DIR=<su build> npm run test:e2e.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
process.loadEnvFile(path.join(import.meta.dirname, "server.env"));

const staticDir = path.resolve(root, process.env.E2E_STATIC_DIR || "apps/web/.next-web");
if (!existsSync(path.join(staticDir, "index.html"))) {
  console.error(`No hay interfaz compilada en ${staticDir}. Corre antes npm run build:web.`);
  process.exit(1);
}

const port = new URL(process.env.E2E_URL).port || "3200";
const child = spawn(path.join(root, "node_modules/.bin/tsx"), ["apps/api/src/server/index.ts"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, PORT: port, LISTEN_HOST: "127.0.0.1", STATIC_DIR: staticDir },
});
child.on("exit", (code, signal) => process.exit(signal ? 1 : (code ?? 0)));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));

// Servidor para los tests de contrato: el de Hono (apps/api/src/server) con
// tsx, en el puerto de API_URL (3100) y con el entorno de server.env (lo ya
// definido en el entorno gana). Solo la API: las páginas no se prueban aquí.
// En CI se prueba el compilado (dist/server.cjs), ver .github/workflows.
import { spawn } from "node:child_process";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
process.loadEnvFile(path.join(import.meta.dirname, "server.env"));

const port = new URL(process.env.API_URL).port || "3100";
const child = spawn(path.join(root, "node_modules/.bin/tsx"), ["apps/api/src/server/index.ts"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, PORT: port, LISTEN_HOST: "127.0.0.1", STATIC_DIR: "" },
});
child.on("exit", (code, signal) => process.exit(signal ? 1 : (code ?? 0)));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));

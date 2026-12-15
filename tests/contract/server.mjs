// Servidor para los tests de contrato: `next dev` en el puerto 3100 con el
// entorno de server.env (lo ya definido en el entorno gana). No usa
// `node --env-file` porque Next pasa las opciones de Node a su proceso hijo
// por NODE_OPTIONS, donde esa opción no se permite.
import { spawn } from "node:child_process";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
process.loadEnvFile(path.join(import.meta.dirname, "server.env"));

const next = path.join(root, "node_modules/next/dist/bin/next");
const port = new URL(process.env.API_URL).port || "3100";
const child = spawn(process.execPath, [next, "dev", "-p", port], {
  cwd: root,
  stdio: "inherit",
  env: process.env,
});
child.on("exit", (code, signal) => process.exit(signal ? 1 : (code ?? 0)));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));

// Desarrollo: el servidor de Hono (la API, con recarga al guardar) en
// API_PORT y `next dev` (las páginas, apps/web) en el puerto de la app, que le
// pasa /api al de Hono (API_PROXY en apps/web/next.config.js). Así la web y la API comparten
// origen, como en producción, y la cookie del refresh token funciona igual.
//
//   npm run dev               # http://localhost:3000
//   PORT=4000 npm run dev     # otro puerto para la app
//   npm run dev:svelte        # la interfaz nueva (apps/web-svelte, con Vite)
//                             # en lugar de la de Next, mientras dura la migración
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
// Next lee el .env solo; el servidor de Hono no: se carga aquí para los dos
const envFile = path.join(root, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const appPort = process.env.PORT ?? process.env.APP_PORT ?? "3000";
const apiPort = process.env.API_PORT ?? "3001";
const bin = (name) => path.join(root, "node_modules/.bin", name);
const svelte = process.env.WEB === "svelte";

// Si en el puerto ya corre el servidor de desarrollo de la app (p. ej. un
// `npm run dev` abierto y ahora `npm run tauri dev`), se reutiliza: este
// proceso solo espera, para que quien lo lanzó no lo vea terminar
const running = await fetch(`http://localhost:${appPort}/api/public/config`, {
  signal: AbortSignal.timeout(2000),
})
  .then((res) => res.ok)
  .catch(() => false);
if (running) {
  console.log(`→ El servidor de desarrollo ya corre en http://localhost:${appPort}: se reutiliza`);
  setInterval(() => {}, 1 << 30);
  for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => process.exit(0));
} else {
  start();
}

function start() {
  const children = [
    spawn(bin("tsx"), ["watch", "--clear-screen=false", "apps/api/src/server/index.ts"], {
      // Desde la raíz, como en producción: los adjuntos van a data/uploads
      cwd: root,
      stdio: "inherit",
      env: { ...process.env, PORT: apiPort, LISTEN_HOST: "127.0.0.1", STATIC_DIR: "" },
    }),
    svelte
      ? // Vite pasa /api al de Hono (server.proxy en apps/web-svelte/vite.config.ts)
        spawn(bin("vite"), ["dev", "--port", appPort, "--strictPort"], {
          cwd: path.join(root, "apps/web-svelte"),
          stdio: "inherit",
          env: { ...process.env, API_PROXY: `http://127.0.0.1:${apiPort}` },
        })
      : spawn(bin("next"), ["dev", "-p", appPort], {
          cwd: path.join(root, "apps/web"),
          stdio: "inherit",
          env: { ...process.env, API_PROXY: `http://127.0.0.1:${apiPort}` },
        }),
  ];

  let exiting = false;
  function stop(code = 0) {
    if (exiting) return;
    exiting = true;
    for (const child of children) child.kill("SIGTERM");
    process.exitCode = code;
  }
  for (const child of children) child.on("exit", (code) => stop(code ?? 1));
  for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => stop(0));
}

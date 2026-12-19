// Desarrollo: el servidor de Hono (la API, con recarga al guardar) en
// API_PORT y Vite (las páginas, apps/web) en el puerto de la app, que le
// pasa /api al de Hono (server.proxy en apps/web/vite.config.ts). Así la
// web y la API comparten origen, como en producción, y la cookie del refresh
// token funciona igual.
//
//   npm run dev               # http://localhost:3000
//   PORT=4000 npm run dev     # otro puerto para la app
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
// El servidor de Hono no lee el .env solo: se carga aquí
const envFile = path.join(root, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const appPort = process.env.PORT ?? process.env.APP_PORT ?? "3000";
const apiPort = process.env.API_PORT ?? "3001";
const bin = (name) => path.join(root, "node_modules/.bin", name);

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

// Sin estas variables la API termina al arrancar (o falla el login), pero
// `tsx watch` sigue vivo y solo se vería el 502 del proxy de Vite
function missingEnv() {
  const missing = ["DATABASE_URL", "ADMIN_PASSWORD"].filter((name) => !process.env[name]);
  if (!process.env.AUTH_SECRET && !process.env.NEXTAUTH_SECRET) missing.push("AUTH_SECRET");
  return missing;
}

// Avisa si la API no responde (p. ej. un error al arrancar). No detiene nada:
// al corregir el código, `tsx watch` la vuelve a levantar
async function warnIfApiDown(stopped) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    if (stopped()) return;
    const up = await fetch(`http://127.0.0.1:${apiPort}/api/public/config`, { signal: AbortSignal.timeout(2000) })
      .then(() => true)
      .catch(() => false);
    if (up) return;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  if (stopped()) return;
  console.error(
    `\n✗ La API no responde en http://127.0.0.1:${apiPort}: las páginas darán error 502.\n` +
      "  Busca más arriba el error con el que terminó (si cambias el .env, reinicia este comando).\n"
  );
}

function start() {
  const missing = missingEnv();
  if (missing.length > 0) {
    console.error(`✗ Faltan variables de entorno: ${missing.join(", ")}`);
    console.error(
      existsSync(envFile)
        ? "  Complétalas en el .env (ver .env.local.example)."
        : "  No hay .env en la raíz: cp .env.local.example .env y completa los valores."
    );
    process.exitCode = 1;
    return;
  }

  const children = [
    spawn(bin("tsx"), ["watch", "--clear-screen=false", "apps/api/src/server/index.ts"], {
      // Desde la raíz, como en producción: los adjuntos van a data/uploads
      cwd: root,
      stdio: "inherit",
      env: { ...process.env, PORT: apiPort, LISTEN_HOST: "127.0.0.1", STATIC_DIR: "" },
    }),
    spawn(bin("vite"), ["dev", "--port", appPort, "--strictPort"], {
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
  void warnIfApiDown(() => exiting);
}

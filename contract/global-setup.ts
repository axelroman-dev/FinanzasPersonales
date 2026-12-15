import { execSync, spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { API_URL, CONTRACT_PORT, DATABASE_URL, serverEnv } from "./env";

const ROOT = path.resolve(import.meta.dirname, "..");

let server: ChildProcess | null = null;
let uploadsDir: string | null = null;

/**
 * Recrea la base de datos de prueba y levanta el servidor (salvo que API_URL
 * apunte a uno que ya corre). Devuelve el teardown.
 */
export default async function setup() {
  console.log(`\n[contrato] Recreando ${DATABASE_URL.replace(/\/\/[^@]*@/, "//***@")}`);
  // Borra la base, aplica las migraciones y corre el seed (AppConfig)
  execSync("npx prisma migrate reset --force", {
    cwd: ROOT,
    env: { ...process.env, DATABASE_URL },
    stdio: "pipe",
  });

  if (!process.env.API_URL) {
    uploadsDir = mkdtempSync(path.join(tmpdir(), "finanzas-contract-"));
    const cmd =
      process.env.CONTRACT_SERVER_CMD ?? `npx next start -p ${CONTRACT_PORT} -H 127.0.0.1`;
    console.log(`[contrato] Levantando el servidor: ${cmd}`);
    server = spawn(cmd, {
      cwd: ROOT,
      shell: true,
      detached: true,
      env: { ...process.env, ...serverEnv(uploadsDir), PORT: String(CONTRACT_PORT) },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    server.stdout?.on("data", (d) => (output += d));
    server.stderr?.on("data", (d) => (output += d));
    try {
      await waitForServer();
    } catch (error) {
      await teardown();
      throw new Error(`${(error as Error).message}\n--- salida del servidor ---\n${output}`);
    }
    // Los errores del servidor ayudan a entender un test que falla
    if (process.env.CONTRACT_SERVER_LOGS) {
      server.stdout?.pipe(process.stdout);
      server.stderr?.pipe(process.stderr);
    }
  }

  // El admin del sistema lo crea el servidor al arrancar: esperar a que exista
  await waitFor(async () => {
    const res = await fetch(`${API_URL}/api/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": "10.255.255.254" },
      body: JSON.stringify({ email: "admin@finanzas.local", password: "x" }),
    });
    // 401 = credenciales malas, pero el servidor ya responde con la DB lista
    return res.status === 401;
  }, "el servidor no terminó de preparar el admin del sistema");

  return teardown;
}

async function teardown() {
  if (server?.pid) {
    try {
      // El grupo entero: npx → next → workers
      process.kill(-server.pid, "SIGTERM");
    } catch {
      // Ya terminó
    }
  }
  server = null;
  if (uploadsDir) rmSync(uploadsDir, { recursive: true, force: true });
  uploadsDir = null;
}

async function waitForServer() {
  await waitFor(async () => {
    if (server && server.exitCode !== null) {
      throw new Error(`El servidor terminó con código ${server.exitCode}`);
    }
    const res = await fetch(`${API_URL}/api/public/config`).catch(() => null);
    return res?.ok ?? false;
  }, `el servidor no respondió en ${API_URL}`);
}

async function waitFor(check: () => Promise<boolean>, message: string, timeoutMs = 90_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Tiempo agotado: ${message}`);
}

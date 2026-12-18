import { existsSync } from "node:fs";
import { serve } from "@hono/node-server";
import { getConnInfo } from "@hono/node-server/conninfo";
import { Hono, type Context } from "hono";
import { prisma } from "@finanzas/api/lib/db";
import { app as api } from "./app";
import { startup } from "./startup";
import { serveSite } from "./static";

/**
 * El servidor de la app: la API (src/server/app.ts) en /api y, si existe, la
 * interfaz compilada (apps/web-svelte/build) en lo demás.
 *
 * - PORT (3000) y LISTEN_HOST (0.0.0.0): dónde escucha.
 * - STATIC_DIR: carpeta de la interfaz compilada. Sin ella (o si no existe)
 *   solo sirve la API, como en desarrollo, donde las páginas las sirve Vite.
 */

const port = Number(process.env.PORT ?? 3000);
const hostname = process.env.LISTEN_HOST ?? "0.0.0.0";
const staticDir = process.env.STATIC_DIR;

/**
 * Sin un proxy inverso delante no llega X-Forwarded-For, y los límites de
 * intentos (lib/rate-limit, que lo lee) contarían a todos como el mismo
 * cliente. Se agrega con la IP de la conexión, como hacía el servidor de Next.
 */
function withClientIp(c: Context): Request {
  const req = c.req.raw;
  if (req.headers.has("x-forwarded-for")) return req;
  const ip = getConnInfo(c).remote.address;
  if (!ip) return req;
  const headers = new Headers(req.headers);
  headers.set("x-forwarded-for", ip);
  return new Request(req, { headers });
}

async function main() {
  try {
    await startup();
  } catch (error) {
    console.error(`✗ ${error instanceof Error ? error.message : error}`);
    process.exit(1);
  }

  const server = new Hono();
  server.all("/api", (c) => api.fetch(withClientIp(c)));
  server.all("/api/*", (c) => api.fetch(withClientIp(c)));
  if (staticDir && existsSync(staticDir)) {
    serveSite(server, staticDir);
  } else if (staticDir) {
    console.warn(`⚠️  No existe STATIC_DIR (${staticDir}): solo se sirve la API`);
  }

  const http = serve({ fetch: server.fetch, port, hostname }, (info) => {
    console.log(`→ Servidor listo en http://${hostname === "0.0.0.0" ? "localhost" : hostname}:${info.port}`);
  });

  // docker stop manda SIGTERM: terminar lo que está en curso y cerrar la DB
  const shutdown = () => {
    http.close(() => {
      void prisma.$disconnect().finally(() => process.exit(0));
    });
    // Si alguna conexión no se cierra, no esperar para siempre
    setTimeout(() => process.exit(0), 10_000).unref();
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

void main();

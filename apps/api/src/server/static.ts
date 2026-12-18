import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Hono } from "hono";
import { serveStatic } from "@hono/node-server/serve-static";

/**
 * Sirve la interfaz compilada (apps/web-svelte/build), una SPA: cualquier
 * ruta que no sea un archivo responde su `index.html` y el router del
 * navegador decide. Un archivo que falta sigue siendo 404.
 *
 * Lo de `/_app/immutable` lleva el hash en el nombre: caché de un año. El
 * HTML no se guarda en caché, para que una versión nueva se vea al recargar.
 *
 * Se registra en la app principal (no como subapp) porque el notFound de una
 * subapp montada con route() no se aplica.
 */
export function serveSite(app: Hono, root: string): void {
  const dir = path.resolve(root);
  const indexFile = path.join(dir, "index.html");
  const spa = existsSync(indexFile);

  app
    .use(
      "*",
      serveStatic({
        root: dir,
        onFound: (filePath, c) => {
          if (c.req.path.startsWith("/_app/immutable/")) {
            c.header("Cache-Control", "public, max-age=31536000, immutable");
          } else if (filePath.endsWith(".html")) {
            c.header("Cache-Control", "no-cache");
          }
        },
      })
    )
    .notFound((c) => {
      // Una ruta de la app (sin extensión) carga index.html. Se lee en cada
      // petición: es pequeño y así un build nuevo se ve sin reiniciar
      if (spa && ["GET", "HEAD"].includes(c.req.method) && !path.extname(c.req.path)) {
        c.header("Cache-Control", "no-cache");
        return c.html(readFileSync(indexFile, "utf8"));
      }
      return c.text("No encontrado", 404);
    });
}

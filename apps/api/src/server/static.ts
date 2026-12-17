import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Hono } from "hono";
import { serveStatic } from "@hono/node-server/serve-static";

/**
 * Sirve la interfaz compilada. Hay dos formas mientras dura la migración del
 * frontend:
 *
 * - El export estático de Next (apps/web), con las convenciones de
 *   `next start`: cada página es `carpeta/index.html` (`trailingSlash`) y
 *   `/movimientos` redirige a `/movimientos/` (308, conserva la query). Lo que
 *   no existe responde su `404.html` con estado 404.
 * - Una SPA (apps/web-svelte, sin `404.html`): cualquier ruta que no sea un
 *   archivo responde su `index.html`, y el router del navegador decide.
 *
 * Lo de `/_next/static` y `/_app/immutable` lleva el hash en el nombre: caché
 * de un año. El HTML no se guarda en caché, para que una versión nueva se vea
 * al recargar.
 *
 * Se registra en la app principal (no como subapp) porque el notFound de una
 * subapp montada con route() no se aplica.
 */
export function serveSite(app: Hono, root: string): void {
  const dir = path.resolve(root);
  const notFoundFile = path.join(dir, "404.html");
  const indexFile = path.join(dir, "index.html");
  const spa = !existsSync(notFoundFile) && existsSync(indexFile);
  const notFoundHtml = existsSync(notFoundFile) ? readFileSync(notFoundFile, "utf8") : "No encontrado";

  app
    .on(["GET", "HEAD"], "*", async (c, next) => {
      const urlPath = c.req.path;
      // Una página sin la barra final: si existe su carpeta, redirigir
      if (!urlPath.endsWith("/") && !path.extname(urlPath)) {
        const page = path.join(dir, path.normalize(urlPath), "index.html");
        if (page.startsWith(dir + path.sep) && existsSync(page)) {
          const url = new URL(c.req.url);
          return c.redirect(`${urlPath}/${url.search}`, 308);
        }
      }
      await next();
    })
    .use(
      "*",
      serveStatic({
        root: dir,
        onFound: (filePath, c) => {
          if (c.req.path.startsWith("/_next/static/") || c.req.path.startsWith("/_app/immutable/")) {
            c.header("Cache-Control", "public, max-age=31536000, immutable");
          } else if (filePath.endsWith(".html")) {
            c.header("Cache-Control", "no-cache");
          }
        },
      })
    )
    .notFound((c) => {
      // SPA: una ruta de la app (sin extensión) carga index.html; un archivo
      // que falta sigue siendo 404. Se lee en cada petición: es pequeño y así
      // un build nuevo se ve sin reiniciar
      if (spa && ["GET", "HEAD"].includes(c.req.method) && !path.extname(c.req.path)) {
        c.header("Cache-Control", "no-cache");
        return c.html(readFileSync(indexFile, "utf8"));
      }
      return c.html(notFoundHtml, 404);
    });
}

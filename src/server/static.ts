import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Hono } from "hono";
import { serveStatic } from "@hono/node-server/serve-static";

/**
 * Sirve el export estático de la web (`next build` con `output: "export"`),
 * con las mismas convenciones que `next start`:
 *
 * - `trailingSlash`: cada página es `carpeta/index.html`; `/movimientos`
 *   redirige a `/movimientos/` (308, conserva la query).
 * - Lo de `/_next/static` lleva el hash en el nombre: caché de un año. El HTML
 *   no se guarda en caché, para que una versión nueva se vea al recargar.
 * - Lo que no existe responde el `404.html` del export con estado 404.
 *
 * Se registra en la app principal (no como subapp) porque el notFound de una
 * subapp montada con route() no se aplica.
 */
export function serveSite(app: Hono, root: string): void {
  const dir = path.resolve(root);
  const notFoundFile = path.join(dir, "404.html");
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
          if (c.req.path.startsWith("/_next/static/")) {
            c.header("Cache-Control", "public, max-age=31536000, immutable");
          } else if (filePath.endsWith(".html")) {
            c.header("Cache-Control", "no-cache");
          }
        },
      })
    )
    .notFound((c) => c.html(notFoundHtml, 404));
}

// Empaqueta el servidor de Hono (src/server/index.ts) en dist/server.cjs.
// Quedan fuera Prisma y sharp, que traen binarios nativos: en la imagen de
// Docker se instalan aparte (ver Dockerfile).
import { readFileSync } from "node:fs";
import path from "node:path";
import { build } from "esbuild";

const root = path.resolve(import.meta.dirname, "..");
// La versión de la app es la del package.json de la raíz (la sube release-please)
const { version } = JSON.parse(readFileSync(path.join(root, "../../package.json"), "utf8"));

await build({
  absWorkingDir: root,
  entryPoints: ["src/server/index.ts"],
  outfile: "dist/server.cjs",
  bundle: true,
  platform: "node",
  target: "node24",
  format: "cjs",
  sourcemap: true,
  external: ["@prisma/client", ".prisma/client", "sharp"],
  // La versión que muestra el aviso de actualización (lib/update-check); en
  // Next la ponía next.config.js
  define: { "process.env.NEXT_PUBLIC_APP_VERSION": JSON.stringify(version) },
  logLevel: "info",
});

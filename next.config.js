// eslint-disable-next-line @typescript-eslint/no-require-imports
const { version } = require("./package.json");

/**
 * Next solo genera las páginas: la API es el servidor de Hono (src/server).
 *
 * - `npm run build:web`: export estático de la web en .next-web, el que sirve
 *   el servidor de Hono (STATIC_DIR). NEXT_OUTPUT=export.
 * - `npm run build:native`: export estático de las apps nativas (Tauri) en
 *   .next-native. NEXT_PUBLIC_TARGET=native. El servidor lo elige el usuario
 *   en el login; NEXT_PUBLIC_API_URL, si se da, es solo la sugerencia inicial.
 * - `next dev` con API_PROXY: le pasa /api al servidor de Hono (ver
 *   scripts/dev.mjs), así la web y la API comparten origen como en producción.
 *
 * Sin ninguno de los dos, `next build` sigue generando el servidor
 * standalone con la API dentro de Next. Se borra en la fase 5 del plan.
 */
const native = process.env.NEXT_PUBLIC_TARGET === "native";
const webExport = process.env.NEXT_OUTPUT === "export";
const apiProxy = process.env.API_PROXY;

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(native || webExport
    ? {
        output: "export",
        // Solo las páginas: las rutas de la API (route.ts) e instrumentation
        // quedan fuera porque no son .tsx
        pageExtensions: ["tsx"],
        // Cada página como carpeta/index.html
        trailingSlash: true,
        // Cada export en su carpeta: no se pisan si corren a la vez
        distDir: native ? ".next-native" : ".next-web",
      }
    : { output: "standalone" }),
  // Versión de la app (la sube release-please en package.json), visible en el
  // menú lateral. Se fija al compilar.
  env: {
    NEXT_PUBLIC_APP_VERSION: version,
  },
  // La app no usa next/image: desactivar el optimizador cierra el endpoint
  // /_next/image, que ha tenido varios CVEs
  images: {
    unoptimized: true,
  },
  // Desarrollo: /api va al servidor de Hono. beforeFiles: antes que el
  // comodín src/app/api/[[...route]], que todavía existe
  ...(apiProxy && {
    async rewrites() {
      return {
        beforeFiles: [{ source: "/api/:path*", destination: `${apiProxy}/api/:path*` }],
        afterFiles: [],
        fallback: [],
      };
    },
  }),
};

module.exports = nextConfig;

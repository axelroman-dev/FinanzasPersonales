/* eslint-disable @typescript-eslint/no-require-imports */
const path = require("node:path");
// La versión de la app es la del package.json de la raíz (la sube release-please)
const { version } = require("../../package.json");
/* eslint-enable @typescript-eslint/no-require-imports */

/**
 * Next solo genera la interfaz: un export estático en .next-web que sirven
 * el servidor de Hono (src/server, STATIC_DIR) y las apps de Tauri
 * (frontendDist). Es el mismo build para las dos; lib/platform distingue al
 * ejecutar. La API es el servidor de Hono.
 *
 * En desarrollo (`npm run dev`, ver scripts/dev.mjs) `next dev` le pasa /api
 * al servidor de Hono (API_PROXY): así la web y la API comparten origen, como
 * en producción. Los rewrites no se permiten con `output: "export"`, así que
 * en ese caso no se exporta (en desarrollo no hace falta).
 */
const apiProxy = process.env.API_PROXY;

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(apiProxy
    ? {
        async rewrites() {
          return [{ source: "/api/:path*", destination: `${apiProxy}/api/:path*` }];
        },
        // Si no, trailingSlash le agrega la barra a /api/... (308) antes del
        // rewrite. Las páginas sin barra se sirven igual
        skipTrailingSlashRedirect: true,
      }
    : { output: "export", distDir: ".next-web" }),
  // El monorepo: los paquetes del workspace (@finanzas/shared y los tipos de
  // @finanzas/api) son TypeScript sin compilar, fuera de esta carpeta
  transpilePackages: ["@finanzas/shared", "@finanzas/client", "@finanzas/api"],
  turbopack: { root: path.join(__dirname, "../..") },
  // Cada página como carpeta/index.html: así la sirven Hono y Tauri
  trailingSlash: true,
  // Versión de la app (la sube release-please en package.json), visible en el
  // menú lateral. Se fija al compilar.
  env: {
    NEXT_PUBLIC_APP_VERSION: version,
  },
  // La app no usa next/image (y el export no tiene el optimizador)
  images: {
    unoptimized: true,
  },
};

module.exports = nextConfig;

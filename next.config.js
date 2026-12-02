// CommonJS a propósito: el Dockerfile copia este archivo tal cual a la imagen
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { version } = require("./package.json");

// Apps nativas (Tauri): export estático solo con las páginas. Las rutas de
// la API (route.ts), el proxy y instrumentation quedan fuera porque
// pageExtensions solo acepta .tsx; la app habla con el servidor por
// NEXT_PUBLIC_API_URL.
const native = process.env.NEXT_PUBLIC_TARGET === "native";
if (native && !process.env.NEXT_PUBLIC_API_URL) {
  throw new Error("NEXT_PUBLIC_API_URL es obligatoria para compilar la app nativa");
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(native
    ? {
        output: "export",
        pageExtensions: ["tsx"],
        // Cada página como carpeta/index.html: así la sirve Tauri
        trailingSlash: true,
        // No pisar el .next de la web si las dos corren a la vez
        distDir: ".next-native",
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
  ...(!native && {
    experimental: {
      serverActions: {
        bodySizeLimit: "2mb",
      },
    },
  }),
};

module.exports = nextConfig;

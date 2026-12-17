import adapter from "@sveltejs/adapter-static";
import { sveltekit } from "@sveltejs/kit/vite";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

// La versión de la app vive en el package.json de la raíz (release-please)
const { version } = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));

export default defineConfig({
  plugins: [
    sveltekit({
      compilerOptions: {
        // Runes en todo el proyecto (las librerías deciden por su cuenta)
        runes: ({ filename }) => (filename.split(/[/\\]/).includes("node_modules") ? undefined : true),
      },
      // SPA estática: ninguna página se prerenderiza (ssr = false) y todas
      // las rutas cargan index.html. El servidor de Hono y Tauri lo sirven
      // para cualquier ruta que no sea un archivo
      adapter: adapter({ fallback: "index.html" }),
    }),
  ],
  define: {
    "import.meta.env.APP_VERSION": JSON.stringify(version),
    // El servidor sugerido de las apps nativas (ver @finanzas/client/native/server)
    "process.env.NEXT_PUBLIC_API_URL": JSON.stringify(process.env.NEXT_PUBLIC_API_URL ?? ""),
  },
  server: {
    // En desarrollo, /api va al servidor de Hono (scripts/dev.mjs): mismo
    // origen que la página, como en producción, y la cookie de sesión funciona
    proxy: process.env.API_PROXY ? { "/api": { target: process.env.API_PROXY } } : undefined,
  },
});

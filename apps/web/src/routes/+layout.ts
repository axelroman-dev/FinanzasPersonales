// SPA: todo se renderiza en el navegador (la misma interfaz para la web y
// las apps de Tauri) y ninguna página se prerenderiza; el adaptador genera
// index.html para todas las rutas (ver vite.config.ts)
export const ssr = false;
// Como el export de apps/web: /movimientos/ con barra final
export const trailingSlash = "always";

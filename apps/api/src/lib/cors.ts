/**
 * CORS para las apps nativas: la de Tauri carga la UI desde su propio origen
 * (tauri://localhost en macOS/iOS, http://tauri.localhost en Windows/Android)
 * y llama a esta API con un token Bearer, sin cookies. Solo se permiten los
 * orígenes de CORS_ORIGINS (separados por comas); vacío = sin CORS.
 */

export function allowedOrigins(env: Record<string, string | undefined> = process.env): string[] {
  return (env.CORS_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

/** Encabezados CORS para `origin`, o null si no está permitido */
export function corsHeaders(origin: string | null, allowed: string[]): Record<string, string> | null {
  if (!origin || !allowed.includes(origin)) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "600",
    // La respuesta cambia según el origen: que ningún caché la mezcle
    Vary: "Origin",
  };
}

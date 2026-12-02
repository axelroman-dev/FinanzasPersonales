/**
 * Cliente de la API para el navegador. En la web la API está en el mismo
 * origen; la app de Tauri apuntará a su servidor con NEXT_PUBLIC_API_URL.
 */
const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  if (res.status === 401 && typeof window !== "undefined") {
    // Cookie inválida o usuario desactivado: cerrar la sesión (ver lib/auth).
    // Es un route handler, no una página: hace falta una navegación completa
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/session-expired";
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(res.status, body?.error ?? `Error ${res.status}`);
  }
  return res.json();
}

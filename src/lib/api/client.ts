/**
 * Cliente de la API para el navegador. En la web la API está en el mismo
 * origen y la sesión es la cookie de NextAuth. Una app nativa (Tauri) apunta
 * a su servidor con NEXT_PUBLIC_API_URL y conecta un AuthAdapter (ver
 * token-auth.ts) que pone el token Bearer y lo renueva.
 */
export const API_BASE = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");

export type AuthAdapter = {
  /** Access token vigente (lo renueva si está por vencer); null sin sesión */
  getAccessToken(): Promise<string | null>;
  /** Tras un 401: intenta renovar la sesión; true si vale la pena reintentar */
  refresh(): Promise<boolean>;
  /** La sesión ya no sirve: mandar al login */
  onSessionLost(): void;
};

let authAdapter: AuthAdapter | null = null;

export function setAuthAdapter(adapter: AuthAdapter | null): void {
  authAdapter = adapter;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

/** URL completa de un endpoint, p. ej. para un enlace de descarga */
export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

/**
 * fetch a la API con la sesión que corresponda. Devuelve la Response tal
 * cual (como fetch) para que cada formulario lea sus propios errores.
 */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const send = async () => {
    const headers = new Headers(init.headers);
    const token = authAdapter ? await authAdapter.getAccessToken() : null;
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return fetch(apiUrl(path), {
      ...init,
      headers,
      // Con token no hacen falta cookies (y otro origen no debe recibirlas)
      credentials: authAdapter ? "omit" : "same-origin",
    });
  };

  let res = await send();
  if (res.status === 401 && authAdapter && (await authAdapter.refresh())) {
    res = await send();
  }
  if (res.status === 401) onUnauthorized();
  return res;
}

function onUnauthorized(): void {
  if (typeof window === "undefined") return;
  if (authAdapter) {
    authAdapter.onSessionLost();
    return;
  }
  // Web: cookie inválida o usuario desactivado; cerrar la sesión (ver lib/auth).
  // Es un route handler, no una página: hace falta una navegación completa
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.href = "/session-expired";
}

/** GET que devuelve el JSON o lanza ApiError (para TanStack Query) */
export async function apiGet<T>(path: string): Promise<T> {
  const res = await apiFetch(path, { headers: { Accept: "application/json" } });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(res.status, body?.error ?? `Error ${res.status}`);
  }
  return res.json();
}

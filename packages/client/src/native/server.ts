/**
 * Servidor al que se conecta la app nativa, elegido por el usuario en el
 * login (como el "servidor propio" de Bitwarden). Se guarda en el
 * almacenamiento local de la app: no es secreto. NEXT_PUBLIC_API_URL, si se
 * compiló con ella, es solo la sugerencia inicial.
 */

import { timeoutSignal } from "@finanzas/client/api/timeout-signal";

const STORAGE_KEY = "finanzas.server-url";

/** Únicos hosts que pueden usar http://: esta computadora, para desarrollo */
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

export type ParsedServer = { ok: true; url: string } | { ok: false; error: string };

/** Normaliza lo que escribió el usuario: https:// por defecto, sin / final */
export function parseServerUrl(input: string): ParsedServer {
  const raw = input.trim();
  if (!raw) return { ok: false, error: "Escribe la dirección del servidor" };
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return { ok: false, error: "La dirección no es válida" };
  }
  if (url.protocol === "http:" && !LOCAL_HOSTS.includes(url.hostname)) {
    // La contraseña viajaría sin cifrar, y en macOS y Linux WebKit bloquea
    // http desde la app (tauri:// cuenta como origen seguro)
    return {
      ok: false,
      error: "El servidor debe usar https://. http:// solo se acepta en esta computadora (localhost), para pruebas.",
    };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { ok: false, error: "La dirección debe empezar con https://" };
  }
  if (url.username || url.password || url.search || url.hash) {
    return { ok: false, error: "Escribe solo la dirección, sin usuario ni parámetros" };
  }
  return { ok: true, url: `${url.origin}${url.pathname}`.replace(/\/+$/, "") };
}

const ENV_SERVER = (() => {
  const env = process.env.NEXT_PUBLIC_API_URL;
  if (!env) return null;
  const parsed = parseServerUrl(env);
  return parsed.ok ? parsed.url : null;
})();

/**
 * El servidor sugerido: NEXT_PUBLIC_API_URL si se compiló con ella y, si no,
 * en `npm run tauri dev` (la app carga la página de `npm run dev` en
 * http://localhost:3000) ese mismo origen. Las apps instaladas cargan la
 * página desde tauri://localhost o http://tauri.localhost: no sugieren nada.
 */
function defaultServer(): string | null {
  if (ENV_SERVER || typeof window === "undefined") return ENV_SERVER;
  const { protocol, hostname, origin } = window.location;
  return protocol === "http:" && (hostname === "localhost" || hostname === "127.0.0.1") ? origin : null;
}

export function getServerUrl(): string | null {
  if (typeof window === "undefined") return defaultServer();
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved === null) return defaultServer();
  // Uno guardado que ya no se acepta (p. ej. http:// en la red) no vale, y
  // tampoco se cae al sugerido: los tokens guardados son de ese servidor. El
  // login vuelve a pedirlo y al elegir otro se cierra esa sesión.
  const parsed = parseServerUrl(saved);
  return parsed.ok ? parsed.url : null;
}

export function saveServerUrl(url: string): void {
  window.localStorage.setItem(STORAGE_KEY, url);
}

/**
 * Comprueba que en `url` haya un servidor de Finanzas Personales que acepte
 * a la app (CORS). Lee /api/public/config, que es público.
 */
export async function checkServer(
  url: string,
  doFetch: typeof fetch = fetch,
  timeoutMs = 8000
): Promise<{ ok: true } | { ok: false; error: string }> {
  let res: Response;
  try {
    res = await doFetch(`${url}/api/public/config`, {
      credentials: "omit",
      signal: timeoutSignal(timeoutMs),
    });
  } catch {
    return {
      ok: false,
      error: `No se pudo conectar con ${url}. Revisa la dirección, que el servidor esté encendido y que acepte la app en CORS_ORIGINS.`,
    };
  }
  const body = res.ok ? await res.json().catch(() => null) : null;
  if (typeof body?.allowRegistration !== "boolean") {
    return { ok: false, error: `${url} no parece un servidor de Finanzas Personales.` };
  }
  return { ok: true };
}

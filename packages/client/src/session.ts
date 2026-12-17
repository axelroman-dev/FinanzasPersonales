import { setApiBase, setAuthAdapter } from "@finanzas/client/api/client";
import {
  createTokenAuth,
  type RefreshLock,
  type StoredTokens,
  type TokenAuth,
  type TokenStorage,
} from "@finanzas/client/api/token-auth";
import { keyringStorage } from "@finanzas/client/native/token-storage";
import { getServerUrl, saveServerUrl } from "@finanzas/client/native/server";
import { isNative } from "@finanzas/client/platform";

/**
 * Iniciar y cerrar sesión, igual en los dos destinos: tokens Bearer (ver
 * lib/api/token-auth). Las apps nativas guardan el par en su almacén seguro;
 * la web guarda el access token en memoria y el navegador el refresh token
 * en una cookie httpOnly (ver lib/web-session).
 */

const LOGIN_PATH = "/login";

/** Avisa a las otras pestañas de la web que se cerró la sesión */
const SESSION_CHANNEL = "finanzas-session";

let auth: TokenAuth | null = null;

/**
 * Sesión perdida: al login, y de vuelta a esta página después de entrar.
 * Carga completa a propósito: descarta todo lo guardado de la sesión.
 */
function toLogin() {
  const here = window.location.pathname + window.location.search;
  const query = here === "/" || here.startsWith(LOGIN_PATH) ? "" : `?callbackUrl=${encodeURIComponent(here)}`;
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`${LOGIN_PATH}${query}`);
}

function memoryStorage(): TokenStorage {
  let value: StoredTokens | null = null;
  return {
    load: async () => value,
    save: async (tokens) => {
      value = tokens;
    },
    clear: async () => {
      value = null;
    },
  };
}

/** Una renovación a la vez entre todas las pestañas (si el navegador lo permite) */
function tabLock<T>(fn: () => Promise<T>): Promise<T> {
  if (typeof navigator === "undefined" || !navigator.locks) return fn();
  return navigator.locks.request("finanzas-token-refresh", fn) as Promise<T>;
}

let broadcast: BroadcastChannel | null | undefined;
function channel(): BroadcastChannel | null {
  if (broadcast === undefined) {
    broadcast = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(SESSION_CHANNEL);
  }
  return broadcast;
}

export type SignInResult = { ok: true } | { ok: false; error: string };

export async function signInWithPassword(email: string, password: string): Promise<SignInResult> {
  if (!auth) return { ok: false, error: "No se pudo iniciar sesión" };
  return auth.login(email, password);
}

/** Hay una sesión vigente (en la web, la cookie todavía sirve) */
export async function hasSession(): Promise<boolean> {
  return (await auth?.getAccessToken()) != null;
}

/** Cierra la sesión y lleva al login; `query` p. ej. "?reset=1" */
export async function signOutToLogin(query = ""): Promise<void> {
  await auth?.logout();
  if (!isNative()) channel()?.postMessage("logout");
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`${LOGIN_PATH}${query}`);
}

/**
 * App nativa: conectarse a otro servidor. Cierra antes la sesión del actual
 * (sus tokens no valen en el nuevo) y la anula allá si responde.
 */
export async function changeServer(url: string): Promise<void> {
  if (isNative()) await auth?.logout();
  saveServerUrl(url);
}

// Al final del módulo: usa las funciones y variables de arriba
if (typeof window !== "undefined") {
  if (isNative()) {
    const server = () => getServerUrl() ?? "";
    setApiBase(server);
    auth = createTokenAuth({ baseUrl: server, storage: keyringStorage(), onSessionLost: toLogin });
  } else {
    auth = createTokenAuth({
      baseUrl: "",
      storage: memoryStorage(),
      refreshCookie: true,
      lock: tabLock satisfies RefreshLock,
      onSessionLost: toLogin,
    });
    // Otra pestaña cerró la sesión: esta también (su access token aún valdría
    // unos minutos)
    channel()?.addEventListener("message", (e) => {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      if (e.data === "logout") window.location.assign(LOGIN_PATH);
    });
  }
  setAuthAdapter(auth);
}

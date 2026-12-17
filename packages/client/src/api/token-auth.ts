import type { AuthAdapter } from "@finanzas/client/api/client";
import { timeoutSignal } from "@finanzas/client/api/timeout-signal";
import { WEB_SESSION_HEADER } from "@finanzas/shared/web-session";

/**
 * Sesión con tokens Bearer (ver /api/token). Renueva el access token antes de
 * que venza y nunca hace dos renovaciones a la vez: el refresh token es de un
 * solo uso y el servidor anula la sesión si llega repetido.
 *
 * - **Apps nativas:** el par se guarda en `storage` (su almacén seguro).
 * - **Web** (`refreshCookie`): el refresh token lo guarda el navegador en una
 *   cookie httpOnly que el servidor pone y que JavaScript no ve; `storage`
 *   solo tiene el access token, en memoria. Al cargar la página se pide uno
 *   con la cookie. Como la cookie es la misma en todas las pestañas, `lock`
 *   hace que renueven de a una.
 */

export type StoredTokens = {
  accessToken: string;
  refreshToken: string;
  /** ms epoch en que vence el access token */
  expiresAt: number;
};

/** Ejecuta `fn` sin que otra pestaña renueve al mismo tiempo */
export type RefreshLock = <T>(fn: () => Promise<T>) => Promise<T>;

export type TokenStorage = {
  load(): Promise<StoredTokens | null>;
  save(tokens: StoredTokens): Promise<void>;
  clear(): Promise<void>;
};

/** En la web el refresh token no viene en el cuerpo (va en la cookie) */
type TokenResponse = { accessToken: string; refreshToken?: string; expiresIn: number };

/** Renovar si al access token le queda menos que esto */
const REFRESH_MARGIN_MS = 60 * 1000;

/** Cuánto esperar a que el servidor anule la sesión al cerrarla */
const REVOKE_TIMEOUT_MS = 5000;

export type TokenAuth = AuthAdapter & {
  login(email: string, password: string): Promise<{ ok: true } | { ok: false; error: string }>;
  logout(): Promise<void>;
};

export function createTokenAuth(options: {
  /** Servidor; función porque el usuario lo puede cambiar */
  baseUrl: string | (() => string);
  storage: TokenStorage;
  onSessionLost: () => void;
  fetch?: typeof fetch;
  now?: () => number;
  /** Web: el refresh token va en una cookie httpOnly (ver lib/web-session) */
  refreshCookie?: boolean;
  lock?: RefreshLock;
}): TokenAuth {
  const doFetch = options.fetch ?? fetch;
  const now = options.now ?? Date.now;
  const cookie = options.refreshCookie ?? false;
  const lock: RefreshLock = options.lock ?? ((fn) => fn());
  // Web: la cookie ya no sirve (o nunca hubo). Evita pedir una renovación en
  // cada petición de las páginas sin sesión, hasta el próximo login
  let noCookieSession = false;
  const base = () =>
    (typeof options.baseUrl === "function" ? options.baseUrl() : options.baseUrl).replace(/\/+$/, "");
  let refreshing: Promise<boolean> | null = null;
  // Sube con cada logout: una renovación que empezó antes no debe guardar
  // (ni borrar) nada después, p. ej. al cambiar de servidor
  let session = 0;

  const post = (path: string, body: unknown, signal?: AbortSignal) =>
    doFetch(`${base()}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(cookie && { [WEB_SESSION_HEADER]: "1" }),
      },
      body: JSON.stringify(body),
      // La web necesita que viaje (y se guarde) la cookie del refresh token
      credentials: cookie ? "same-origin" : "omit",
      signal,
    });

  const store = (t: TokenResponse) =>
    options.storage.save({
      accessToken: t.accessToken,
      refreshToken: t.refreshToken ?? "",
      expiresAt: now() + t.expiresIn * 1000,
    });

  async function doRefresh(): Promise<boolean> {
    const started = session;
    let body: unknown = {};
    if (!cookie) {
      const current = await options.storage.load();
      if (!current) return false;
      body = { refreshToken: current.refreshToken };
    } else if (noCookieSession) {
      return false;
    }
    let res: Response;
    try {
      res = await post("/api/token/refresh", body);
    } catch {
      // Sin red: conservar la sesión para reintentar después
      return false;
    }
    if (session !== started) return false;
    if (!res.ok) {
      await options.storage.clear();
      if (cookie) noCookieSession = true;
      return false;
    }
    const tokens: TokenResponse = await res.json();
    if (session !== started) return false;
    await store(tokens);
    return true;
  }

  function refresh(): Promise<boolean> {
    refreshing ??= (cookie ? lock(doRefresh) : doRefresh()).finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  return {
    async login(email, password) {
      const res = await post("/api/token", { email, password });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: body.error ?? "No se pudo iniciar sesión" };
      noCookieSession = false;
      await store(body);
      return { ok: true };
    },

    async logout() {
      session++;
      const current = await options.storage.load();
      await options.storage.clear();
      // Web: el servidor anula la sesión de la cookie y la borra
      const body = cookie ? {} : current && { refreshToken: current.refreshToken };
      if (cookie) noCookieSession = true;
      if (body) {
        // Con tope: si el servidor no responde, la sesión local ya se cerró
        await post("/api/token/revoke", body, timeoutSignal(REVOKE_TIMEOUT_MS)).catch(() => {});
      }
    },

    async getAccessToken() {
      if (refreshing) await refreshing;
      let tokens = await options.storage.load();
      // Web recién cargada: el access token se pide con la cookie
      const missing = cookie && !tokens;
      if (missing || (tokens && tokens.expiresAt - now() < REFRESH_MARGIN_MS)) {
        await refresh();
        tokens = await options.storage.load();
      }
      return tokens?.accessToken ?? null;
    },

    refresh,

    onSessionLost: options.onSessionLost,
  };
}

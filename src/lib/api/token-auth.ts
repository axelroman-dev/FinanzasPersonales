import type { AuthAdapter } from "@/lib/api/client";
import { timeoutSignal } from "@/lib/api/timeout-signal";

/**
 * Sesión con tokens Bearer para las apps nativas (ver /api/token). Guarda el
 * par en `storage` (en Tauri, su almacén seguro), renueva el access token
 * antes de que venza y nunca hace dos renovaciones a la vez: el refresh token
 * es de un solo uso y el servidor anula la sesión si llega repetido.
 */

export type StoredTokens = {
  accessToken: string;
  refreshToken: string;
  /** ms epoch en que vence el access token */
  expiresAt: number;
};

export type TokenStorage = {
  load(): Promise<StoredTokens | null>;
  save(tokens: StoredTokens): Promise<void>;
  clear(): Promise<void>;
};

type TokenResponse = { accessToken: string; refreshToken: string; expiresIn: number };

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
}): TokenAuth {
  const doFetch = options.fetch ?? fetch;
  const now = options.now ?? Date.now;
  const base = () =>
    (typeof options.baseUrl === "function" ? options.baseUrl() : options.baseUrl).replace(/\/+$/, "");
  let refreshing: Promise<boolean> | null = null;
  // Sube con cada logout: una renovación que empezó antes no debe guardar
  // (ni borrar) nada después, p. ej. al cambiar de servidor
  let session = 0;

  const post = (path: string, body: unknown, signal?: AbortSignal) =>
    doFetch(`${base()}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      credentials: "omit",
      signal,
    });

  const store = (t: TokenResponse) =>
    options.storage.save({
      accessToken: t.accessToken,
      refreshToken: t.refreshToken,
      expiresAt: now() + t.expiresIn * 1000,
    });

  async function doRefresh(): Promise<boolean> {
    const started = session;
    const current = await options.storage.load();
    if (!current) return false;
    let res: Response;
    try {
      res = await post("/api/token/refresh", { refreshToken: current.refreshToken });
    } catch {
      // Sin red: conservar la sesión para reintentar después
      return false;
    }
    if (session !== started) return false;
    if (!res.ok) {
      await options.storage.clear();
      return false;
    }
    const tokens: TokenResponse = await res.json();
    if (session !== started) return false;
    await store(tokens);
    return true;
  }

  function refresh(): Promise<boolean> {
    refreshing ??= doRefresh().finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  return {
    async login(email, password) {
      const res = await post("/api/token", { email, password });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: body.error ?? "No se pudo iniciar sesión" };
      await store(body);
      return { ok: true };
    },

    async logout() {
      session++;
      const current = await options.storage.load();
      await options.storage.clear();
      if (current) {
        // Con tope: si el servidor no responde, la sesión local ya se cerró
        await post("/api/token/revoke", { refreshToken: current.refreshToken }, timeoutSignal(REVOKE_TIMEOUT_MS)).catch(
          () => {}
        );
      }
    },

    async getAccessToken() {
      if (refreshing) await refreshing;
      let tokens = await options.storage.load();
      if (tokens && tokens.expiresAt - now() < REFRESH_MARGIN_MS) {
        await refresh();
        tokens = await options.storage.load();
      }
      return tokens?.accessToken ?? null;
    },

    refresh,

    onSessionLost: options.onSessionLost,
  };
}

import type { StoredTokens, TokenStorage } from "@finanzas/client/api/token-auth";

/**
 * Tokens en el almacén seguro del sistema (llavero del SO), vía los comandos
 * de src-tauri. Se guarda copia en memoria para no ir al llavero en cada
 * petición.
 */
export function keyringStorage(): TokenStorage {
  let cache: StoredTokens | null | undefined;
  const invoke = async <T>(cmd: string, args?: Record<string, unknown>) => {
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<T>(cmd, args);
  };

  return {
    async load() {
      if (cache === undefined) {
        const raw = await invoke<string | null>("tokens_load");
        try {
          cache = raw ? (JSON.parse(raw) as StoredTokens) : null;
        } catch {
          cache = null;
        }
      }
      return cache;
    },
    async save(tokens) {
      cache = tokens;
      await invoke("tokens_save", { value: JSON.stringify(tokens) });
    },
    async clear() {
      cache = null;
      await invoke("tokens_clear");
    },
  };
}

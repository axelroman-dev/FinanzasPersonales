import { getServerUrl } from "@finanzas/client/native/server";
import { isNative } from "@finanzas/client/platform";

/**
 * Servidor elegido en la app nativa (null si aún no hay). Solo lo cambia
 * ServerPicker, que llama a refresh() después de guardarlo.
 */
export const server = $state({ url: getServerUrl() });

export function refreshServer() {
  server.url = getServerUrl();
}

/** La app nativa no sabe a quién preguntar hasta elegir servidor */
export function needsServer(): boolean {
  return isNative() && server.url === null;
}

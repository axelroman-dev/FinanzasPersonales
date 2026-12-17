/**
 * AbortSignal que se cancela a los `ms`. Como AbortSignal.timeout, pero
 * también en WebViews sin él (WebKit anterior a Safari 16, p. ej. macOS
 * Catalina), que lo harían fallar antes de enviar la petición.
 */
export function timeoutSignal(ms: number): AbortSignal {
  if (typeof AbortSignal.timeout === "function") return AbortSignal.timeout(ms);
  const controller = new AbortController();
  setTimeout(() => controller.abort(new DOMException("Tiempo de espera agotado", "TimeoutError")), ms);
  return controller.signal;
}

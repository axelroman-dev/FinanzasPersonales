/**
 * La misma interfaz (un solo build estático) corre en el navegador y en las
 * apps nativas de Tauri. Se distingue al ejecutar: Tauri inyecta
 * __TAURI_INTERNALS__ en la página antes de que cargue.
 */
export function isNative(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

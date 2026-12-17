import { useSyncExternalStore } from "react";

/**
 * La misma web (un solo build, export estático) corre en el navegador y en
 * las apps nativas de Tauri. Se distingue al ejecutar: Tauri inyecta
 * __TAURI_INTERNALS__ en la página antes de que cargue.
 */
export function isNative(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

const noSubscribe = () => () => {};

/**
 * isNative() para el render. Al prerenderizar (y al hidratar) da false,
 * igual que el HTML del export; después, el valor real.
 */
export function useIsNative(): boolean {
  return useSyncExternalStore(noSubscribe, isNative, () => false);
}

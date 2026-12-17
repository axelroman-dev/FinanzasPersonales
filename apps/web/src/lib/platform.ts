import { useSyncExternalStore } from "react";
import { isNative } from "@finanzas/client/platform";

export { isNative };

const noSubscribe = () => () => {};

/**
 * isNative() para el render. Al prerenderizar (y al hidratar) da false,
 * igual que el HTML del export; después, el valor real.
 */
export function useIsNative(): boolean {
  return useSyncExternalStore(noSubscribe, isNative, () => false);
}

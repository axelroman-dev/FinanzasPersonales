import { createQuery, QueryClient, useQueryClient } from "@tanstack/svelte-query";
import { apiGet } from "@finanzas/client/api/client";
import type { AccountDTO } from "@finanzas/api/lib/queries/accounts";
import type { MeDTO } from "@finanzas/api/lib/queries/me";
import type { ConverterSnapshot } from "@finanzas/shared/converter";
import type { PublicConfigDTO } from "@finanzas/api/lib/queries/public-config";
import type { UpdateInfo } from "@finanzas/api/lib/update-check";

/**
 * Lecturas de la API con TanStack Query, con las mismas llaves que apps/web
 * (lib/api/queries), para que las mutaciones invaliden lo mismo que se leyó.
 */
export const queryKeys = {
  me: ["me"] as const,
  accounts: ["accounts"] as const,
  rates: ["rates"] as const,
  publicConfig: ["public-config"] as const,
  adminUpdate: ["admin", "update"] as const,
};

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Un 401 ya manda al login; reintentar solo retrasa el error
        retry: 1,
        // Avisar de cualquier cambio. Por defecto solo avisa de las
        // propiedades que ya se leyeron, y una plantilla que corta antes
        // (`!me.data || !accounts.data`) nunca lee las demás: si su respuesta
        // llega primero, la página se queda esperando
        notifyOnChangeProps: "all",
      },
    },
  });
}

export function createMe() {
  return createQuery(() => ({ queryKey: queryKeys.me, queryFn: () => apiGet<MeDTO>("/api/me") }));
}

export function createPublicConfig() {
  return createQuery(() => ({
    queryKey: queryKeys.publicConfig,
    queryFn: () => apiGet<PublicConfigDTO>("/api/public/config"),
  }));
}

/** Solo el admin puede actualizar el servidor */
export function createAvailableUpdate(enabled: () => boolean) {
  return createQuery(() => ({
    queryKey: queryKeys.adminUpdate,
    queryFn: () => apiGet<UpdateInfo | null>("/api/admin/update"),
    enabled: enabled(),
    staleTime: 60 * 60 * 1000,
  }));
}

export function createAccounts() {
  return createQuery(() => ({
    queryKey: queryKeys.accounts,
    queryFn: () => apiGet<AccountDTO[]>("/api/accounts"),
  }));
}

export function createRates() {
  return createQuery(() => ({
    queryKey: queryKeys.rates,
    queryFn: () => apiGet<ConverterSnapshot>("/api/rates"),
  }));
}

/** Después de guardar algo: vuelve a pedir a la API lo que se está mostrando */
export function useRefreshData() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries();
}

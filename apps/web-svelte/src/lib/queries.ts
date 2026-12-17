import { createQuery, QueryClient } from "@tanstack/svelte-query";
import { apiGet } from "@finanzas/client/api/client";
import type { MeDTO } from "@finanzas/api/lib/queries/me";
import type { PublicConfigDTO } from "@finanzas/api/lib/queries/public-config";
import type { UpdateInfo } from "@finanzas/api/lib/update-check";

/**
 * Lecturas de la API con TanStack Query, con las mismas llaves que apps/web
 * (lib/api/queries), para que las mutaciones invaliden lo mismo que se leyó.
 */
export const queryKeys = {
  me: ["me"] as const,
  publicConfig: ["public-config"] as const,
  adminUpdate: ["admin", "update"] as const,
};

export function makeQueryClient() {
  return new QueryClient({
    // Un 401 ya manda al login; reintentar solo retrasa el error
    defaultOptions: { queries: { retry: 1 } },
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

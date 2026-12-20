import { createInfiniteQuery, createQuery, keepPreviousData, QueryClient, useQueryClient } from "@tanstack/svelte-query";
import { apiFetch, apiGet } from "@finanzas/client/api/client";
import type { AccountDTO } from "@finanzas/api/lib/queries/accounts";
import type { MeDTO } from "@finanzas/api/lib/queries/me";
import type { DashboardDTO } from "@finanzas/api/lib/queries/dashboard";
import type { CategoryMonthTotalsDTO } from "@finanzas/api/lib/queries/categories";
import type { ReportDTO } from "@finanzas/api/lib/queries/reports";
import type { getCurrencyFormProps } from "@finanzas/api/lib/onboarding";
import type { AdminSettingsDTO, AdminStatsDTO, AdminUsersDTO } from "@finanzas/api/lib/queries/admin";
import type { SubscriptionsDTO } from "@finanzas/api/lib/queries/subscriptions";
import type { WishlistDTO } from "@finanzas/api/lib/queries/wishlist";
import type { CategoryNode } from "@finanzas/api/lib/categories";
import type { ConverterSnapshot } from "@finanzas/shared/converter";
import type { PublicConfigDTO } from "@finanzas/api/lib/queries/public-config";
import type { UpdateInfo } from "@finanzas/api/lib/update-check";
import type { TransactionPageDTO } from "@finanzas/api/lib/queries/transactions";
import type { TransactionFilters } from "@finanzas/shared/transaction-filters";
import type { TransactionFormOptions } from "#lib/components/transactions/types.ts";

/**
 * Lecturas de la API con TanStack Query, con las mismas llaves que apps/web
 * (lib/api/queries), para que las mutaciones invaliden lo mismo que se leyó.
 */
export const queryKeys = {
  me: ["me"] as const,
  accounts: ["accounts"] as const,
  archivedAccounts: ["accounts", "archived"] as const,
  rates: ["rates"] as const,
  publicConfig: ["public-config"] as const,
  adminUpdate: ["admin", "update"] as const,
  dashboard: ["dashboard"] as const,
  categories: ["categories"] as const,
  categoryMonthTotals: ["categories", "month-totals"] as const,
  subscriptions: ["subscriptions"] as const,
  wishlist: ["wishlist"] as const,
  adminStats: ["admin", "stats"] as const,
  adminUsers: ["admin", "users"] as const,
  adminSettings: ["admin", "settings"] as const,
  currencySettings: ["profile", "currencies"] as const,
  report: (from: string, to: string) => ["reports", from, to] as const,
  transactionFormOptions: ["transactions", "form-options"] as const,
  transactions: (filters: TransactionFilters) => ["transactions", "list", filters] as const,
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

/** enabled: en la app nativa, falso hasta elegir servidor */
export function createMe(enabled: () => boolean = () => true) {
  return createQuery(() => ({
    queryKey: queryKeys.me,
    queryFn: () => apiGet<MeDTO>("/api/me"),
    enabled: enabled(),
  }));
}

export function createPublicConfig(enabled: () => boolean = () => true) {
  return createQuery(() => ({
    queryKey: queryKeys.publicConfig,
    queryFn: () => apiGet<PublicConfigDTO>("/api/public/config"),
    enabled: enabled(),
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

export function createArchivedAccounts() {
  return createQuery(() => ({
    queryKey: queryKeys.archivedAccounts,
    queryFn: () => apiGet<AccountDTO[]>("/api/accounts?archived=true"),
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

export function createDashboard() {
  return createQuery(() => ({
    queryKey: queryKeys.dashboard,
    queryFn: () => apiGet<DashboardDTO>("/api/dashboard"),
  }));
}

export function createCategories() {
  return createQuery(() => ({
    queryKey: queryKeys.categories,
    queryFn: () => apiGet<CategoryNode[]>("/api/categories"),
  }));
}

export function createCategoryMonthTotals() {
  return createQuery(() => ({
    queryKey: queryKeys.categoryMonthTotals,
    queryFn: () => apiGet<CategoryMonthTotalsDTO>("/api/categories/month-totals"),
  }));
}

export function createSubscriptions() {
  return createQuery(() => ({
    queryKey: queryKeys.subscriptions,
    queryFn: () => apiGet<SubscriptionsDTO>("/api/subscriptions"),
  }));
}

export function createWishlist() {
  return createQuery(() => ({
    queryKey: queryKeys.wishlist,
    queryFn: () => apiGet<WishlistDTO>("/api/wishlist"),
  }));
}

export function createReport(range: () => { from: string; to: string }) {
  return createQuery(() => {
    const { from, to } = range();
    return {
      queryKey: queryKeys.report(from, to),
      queryFn: () => apiGet<ReportDTO>(`/api/reports?${new URLSearchParams({ from, to }).toString()}`),
      // Al cambiar el rango se queda el reporte anterior mientras llega el nuevo
      placeholderData: keepPreviousData,
    };
  });
}

export type CurrencyFormProps = Awaited<ReturnType<typeof getCurrencyFormProps>>;

export function createCurrencySettings() {
  return createQuery(() => ({
    queryKey: queryKeys.currencySettings,
    queryFn: () => apiGet<CurrencyFormProps>("/api/profile/currencies"),
  }));
}

export function createAdminStats() {
  return createQuery(() => ({ queryKey: queryKeys.adminStats, queryFn: () => apiGet<AdminStatsDTO>("/api/admin/stats") }));
}

export function createAdminUsers() {
  return createQuery(() => ({ queryKey: queryKeys.adminUsers, queryFn: () => apiGet<AdminUsersDTO>("/api/admin/users") }));
}

export function createAdminSettings() {
  return createQuery(() => ({
    queryKey: queryKeys.adminSettings,
    queryFn: () => apiGet<AdminSettingsDTO>("/api/admin/settings"),
  }));
}

/** Datos de un enlace de correo (invitación o restablecer); null si no vale o venció */
export function createEmailLink<T>(path: string, token: string) {
  return createQuery(() => ({
    queryKey: ["email-link", path, token],
    queryFn: async () => {
      if (!token) return null;
      const res = await apiFetch(`${path}?token=${encodeURIComponent(token)}`);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Error ${res.status}`);
      return (await res.json()) as T;
    },
    retry: false,
  }));
}

export function createTransactionFormOptions() {
  return createQuery(() => ({
    queryKey: queryKeys.transactionFormOptions,
    queryFn: () => apiGet<TransactionFormOptions>("/api/transactions/form-options"),
  }));
}

/** Los movimientos por páginas de días completos (`fetchNextPage` trae los anteriores) */
export function createTransactionPages(filters: () => TransactionFilters) {
  return createInfiniteQuery(() => {
    const f = filters();
    return {
      queryKey: queryKeys.transactions(f),
      queryFn: ({ pageParam }: { pageParam: string | null }) => {
        const entries = Object.entries({ ...f, before: pageParam }).filter((e): e is [string, string] => Boolean(e[1]));
        return apiGet<TransactionPageDTO>(`/api/transactions/page?${new URLSearchParams(entries).toString()}`);
      },
      initialPageParam: null as string | null,
      getNextPageParam: (last: TransactionPageDTO) => last.nextBefore,
      // Al cambiar un filtro se queda la lista anterior mientras llega la nueva
      placeholderData: keepPreviousData,
    };
  });
}

/** Después de guardar algo: vuelve a pedir a la API lo que se está mostrando */
/** Borra todo el caché: la sesión cambió (p. ej. terminó la bienvenida) */
export function useResetSession() {
  const queryClient = useQueryClient();
  return () => queryClient.clear();
}

export function useRefreshData() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries();
}

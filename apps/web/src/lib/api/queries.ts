"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiFetch, apiGet } from "@finanzas/client/api/client";
import type { AccountDTO } from "@finanzas/api/lib/queries/accounts";
import type { MeDTO } from "@finanzas/api/lib/queries/me";
import type { WishlistDTO } from "@finanzas/api/lib/queries/wishlist";
import type { CategoryMonthTotalsDTO } from "@finanzas/api/lib/queries/categories";
import type { CategoryNode } from "@finanzas/api/lib/categories";
import type { SubscriptionsDTO } from "@finanzas/api/lib/queries/subscriptions";
import type { TransactionRowDTO } from "@finanzas/api/lib/queries/transactions";
import type { TransactionFilters } from "@finanzas/shared/transaction-filters";
import type { DashboardDTO } from "@finanzas/api/lib/queries/dashboard";
import type { ReportDTO } from "@finanzas/api/lib/queries/reports";
import type { getCurrencyFormProps } from "@finanzas/api/lib/onboarding";
import type { AdminSettingsDTO, AdminStatsDTO, AdminUsersDTO } from "@finanzas/api/lib/queries/admin";
import type { UpdateInfo } from "@finanzas/api/lib/update-check";
import type { PublicConfigDTO } from "@finanzas/api/lib/queries/public-config";
import type { ConverterSnapshot } from "@finanzas/shared/converter";
import type { TransactionFormOptions } from "@/components/transactions/transaction-actions";

/**
 * Lecturas de la API con TanStack Query. Las llaves viven aquí para que las
 * mutaciones invaliden lo mismo que se leyó.
 */
export const queryKeys = {
  me: ["me"] as const,
  accounts: ["accounts"] as const,
  rates: ["rates"] as const,
  transactionFormOptions: ["transactions", "form-options"] as const,
  wishlist: ["wishlist"] as const,
  categories: ["categories"] as const,
  categoryMonthTotals: ["categories", "month-totals"] as const,
  subscriptions: ["subscriptions"] as const,
  dashboard: ["dashboard"] as const,
  currencySettings: ["profile", "currencies"] as const,
  adminStats: ["admin", "stats"] as const,
  adminUsers: ["admin", "users"] as const,
  adminSettings: ["admin", "settings"] as const,
  adminUpdate: ["admin", "update"] as const,
  publicConfig: ["public-config"] as const,
  report: (from: string, to: string) => ["reports", from, to] as const,
  transactions: (filters: TransactionFilters) => ["transactions", "list", filters] as const,
};

export function useMe({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: queryKeys.me, queryFn: () => apiGet<MeDTO>("/api/me"), enabled });
}

export function useAccounts() {
  return useQuery({
    queryKey: queryKeys.accounts,
    queryFn: () => apiGet<AccountDTO[]>("/api/accounts"),
  });
}

export function useRates() {
  return useQuery({
    queryKey: queryKeys.rates,
    queryFn: () => apiGet<ConverterSnapshot>("/api/rates"),
  });
}

export function useTransactionFormOptions() {
  return useQuery({
    queryKey: queryKeys.transactionFormOptions,
    queryFn: () => apiGet<TransactionFormOptions>("/api/transactions/form-options"),
  });
}

export function useWishlist() {
  return useQuery({
    queryKey: queryKeys.wishlist,
    queryFn: () => apiGet<WishlistDTO>("/api/wishlist"),
  });
}

export function useCategories() {
  return useQuery({
    queryKey: queryKeys.categories,
    queryFn: () => apiGet<CategoryNode[]>("/api/categories"),
  });
}

export function useCategoryMonthTotals() {
  return useQuery({
    queryKey: queryKeys.categoryMonthTotals,
    queryFn: () => apiGet<CategoryMonthTotalsDTO>("/api/categories/month-totals"),
  });
}

export function useSubscriptions() {
  return useQuery({
    queryKey: queryKeys.subscriptions,
    queryFn: () => apiGet<SubscriptionsDTO>("/api/subscriptions"),
  });
}

export function useTransactions(filters: TransactionFilters) {
  const query = new URLSearchParams(
    Object.entries(filters).filter((e): e is [string, string] => Boolean(e[1]))
  ).toString();
  return useQuery({
    queryKey: queryKeys.transactions(filters),
    queryFn: () => apiGet<TransactionRowDTO[]>(`/api/transactions${query ? `?${query}` : ""}`),
    // Al cambiar un filtro se queda la lista anterior mientras llega la nueva
    placeholderData: keepPreviousData,
  });
}

export function useDashboard() {
  return useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: () => apiGet<DashboardDTO>("/api/dashboard"),
  });
}

export function useReport(from: string, to: string) {
  return useQuery({
    queryKey: queryKeys.report(from, to),
    queryFn: () =>
      apiGet<ReportDTO>(`/api/reports?${new URLSearchParams({ from, to }).toString()}`),
    placeholderData: keepPreviousData,
  });
}

export type CurrencyFormProps = Awaited<ReturnType<typeof getCurrencyFormProps>>;

export function useCurrencySettings() {
  return useQuery({
    queryKey: queryKeys.currencySettings,
    queryFn: () => apiGet<CurrencyFormProps>("/api/profile/currencies"),
  });
}

export function useAdminStats() {
  return useQuery({
    queryKey: queryKeys.adminStats,
    queryFn: () => apiGet<AdminStatsDTO>("/api/admin/stats"),
  });
}

export function useAdminUsers() {
  return useQuery({
    queryKey: queryKeys.adminUsers,
    queryFn: () => apiGet<AdminUsersDTO>("/api/admin/users"),
  });
}

export function useAdminSettings() {
  return useQuery({
    queryKey: queryKeys.adminSettings,
    queryFn: () => apiGet<AdminSettingsDTO>("/api/admin/settings"),
  });
}

/** Versión nueva del servidor (solo la consulta un admin) */
export function useAvailableUpdate(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.adminUpdate,
    queryFn: () => apiGet<UpdateInfo | null>("/api/admin/update"),
    enabled,
    staleTime: 60 * 60 * 1000,
  });
}

/** Opciones de las páginas sin sesión (registro abierto, recuperar contraseña) */
export function usePublicConfig({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: queryKeys.publicConfig,
    queryFn: () => apiGet<PublicConfigDTO>("/api/public/config"),
    enabled,
  });
}

/** Valida el enlace de un correo (invitación o recuperación); null si no vale */
export function useEmailLink<T>(path: string, token: string) {
  return useQuery({
    queryKey: ["email-link", path, token],
    queryFn: async () => {
      if (!token) return null;
      const res = await apiFetch(`${path}?token=${encodeURIComponent(token)}`);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Error ${res.status}`);
      return (await res.json()) as T;
    },
    retry: false,
  });
}

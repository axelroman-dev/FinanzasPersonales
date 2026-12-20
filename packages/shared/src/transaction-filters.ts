import { TX_TYPES } from "./transaction-defaults";
import { dateParam, enumParam, firstParam } from "./search-params";

/**
 * Filtros de la lista de Movimientos. Sin DB: los usan la página (en el
 * navegador) y la API (ver lib/queries/transactions).
 */
export type TransactionFilters = {
  /** YYYY-MM-DD */
  from?: string;
  to?: string;
  type?: (typeof TX_TYPES)[number];
  accountId?: string;
  categoryId?: string;
  /** "true" / "false" */
  msi?: string;
  /** Palabras de la descripción */
  q?: string;
};

/**
 * Filtros desde la URL (de la página o de la API). Lo que no tenga forma
 * válida se ignora (ver lib/search-params).
 */
export function parseTransactionFilters(params: Pick<URLSearchParams, "get">): TransactionFilters {
  const get = (key: string) => params.get(key) ?? undefined;
  return {
    from: dateParam(get("from")),
    to: dateParam(get("to")),
    type: enumParam(get("type"), TX_TYPES),
    accountId: firstParam(get("accountId")),
    categoryId: firstParam(get("categoryId")),
    msi: firstParam(get("msi")),
    q: get("q")?.trim() || undefined,
  };
}


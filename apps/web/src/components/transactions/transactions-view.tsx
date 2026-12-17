"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { newTransactionDefaults } from "@finanzas/shared/transaction-defaults";
import { parseTransactionFilters } from "@finanzas/shared/transaction-filters";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, ArrowLeftRight } from "lucide-react";
import { TransactionsTable } from "@/components/transactions/transactions-table";
import { TransactionFilters } from "@/components/transactions/transaction-filters";
import { TransactionActions } from "@/components/transactions/transaction-actions";
import { PageError, PageSkeleton } from "@/components/shared/page-states";
import { useTransactionFormOptions, useTransactions } from "@/lib/api/queries";

/** Página de Movimientos: lee de la API con los filtros de la URL */
export function TransactionsView() {
  const searchParams = useSearchParams();
  // Lo que no tenga forma válida se ignora (ver lib/search-params)
  const filters = useMemo(() => parseTransactionFilters(searchParams), [searchParams]);
  const list = useTransactions(filters);
  const options = useTransactionFormOptions();

  const error = list.error ?? options.error;
  if (error) return <PageError what="los movimientos" error={error} />;
  if (!list.data || !options.data) return <PageSkeleton />;

  const transactions = list.data;
  const formOptions = options.data;
  const categories = formOptions.categories ?? [];

  // El movimiento nuevo arranca con los filtros activos (cuenta, tipo, categoría)
  const createDefaults = newTransactionDefaults(
    filters,
    formOptions.accounts.map((a) => a.id),
    categories
  );

  return (
    <div className="p-4 sm:p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Movimientos</h1>
          <p className="text-muted-foreground">
            Todos tus gastos, ingresos y transferencias
          </p>
        </div>
        <TransactionActions mode="create" {...formOptions} defaults={createDefaults}>
          <Button>
            <Plus className="h-4 w-4" />
            Nuevo movimiento
          </Button>
        </TransactionActions>
      </div>

      <TransactionFilters
        accounts={formOptions.accounts}
        categories={categories}
      />

      {transactions.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center p-12 text-center">
            <ArrowLeftRight className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No hay movimientos</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Ajusta los filtros o crea tu primer movimiento
            </p>
          </CardContent>
        </Card>
      ) : (
        <TransactionsTable
          transactions={transactions}
          formOptions={formOptions}
        />
      )}
    </div>
  );
}
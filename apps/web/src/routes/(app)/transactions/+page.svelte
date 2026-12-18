<script lang="ts">
  import { page } from "$app/state";
  import { ArrowLeftRight, Plus } from "@lucide/svelte";
  import { newTransactionDefaults } from "@finanzas/shared/transaction-defaults";
  import { parseTransactionFilters } from "@finanzas/shared/transaction-filters";
  import PageError from "#lib/components/shared/PageError.svelte";
  import PageSkeleton from "#lib/components/shared/PageSkeleton.svelte";
  import TransactionDialog from "#lib/components/transactions/TransactionDialog.svelte";
  import TransactionFilters from "#lib/components/transactions/TransactionFilters.svelte";
  import TransactionsTable from "#lib/components/transactions/TransactionsTable.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import Card from "#lib/components/ui/Card.svelte";
  import { createTransactionFormOptions, createTransactions } from "#lib/queries.ts";

  // Lo que no tenga forma válida se ignora (ver @finanzas/shared/search-params)
  const filters = $derived(parseTransactionFilters(page.url.searchParams));
  const list = createTransactions(() => filters);
  const options = createTransactionFormOptions();

  const error = $derived(list.error ?? options.error);
</script>

{#if error}
  <PageError what="los movimientos" {error} />
{:else if !list.data || !options.data}
  <PageSkeleton />
{:else}
  {@const formOptions = options.data}
  {@const categories = formOptions.categories ?? []}
  <div class="p-4 sm:p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
    <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl sm:text-3xl font-bold tracking-tight">Movimientos</h1>
        <p class="text-muted-foreground">Todos tus gastos, ingresos y transferencias</p>
      </div>
      <!-- El movimiento nuevo arranca con los filtros activos (cuenta, tipo, categoría) -->
      <TransactionDialog
        mode="create"
        options={formOptions}
        defaults={newTransactionDefaults(
          filters,
          formOptions.accounts.map((a) => a.id),
          categories
        )}
      >
        {#snippet trigger(props)}
          <Button {...props}><Plus class="h-4 w-4" />Nuevo movimiento</Button>
        {/snippet}
      </TransactionDialog>
    </div>

    <TransactionFilters accounts={formOptions.accounts} {categories} />

    {#if list.data.length === 0}
      <Card class="border-dashed">
        <div class="flex flex-col items-center justify-center p-12 text-center">
          <ArrowLeftRight class="h-12 w-12 text-muted-foreground mb-4" />
          <h3 class="text-lg font-semibold mb-2">No hay movimientos</h3>
          <p class="text-sm text-muted-foreground mb-4">Ajusta los filtros o crea tu primer movimiento</p>
        </div>
      </Card>
    {:else}
      <TransactionsTable transactions={list.data} {formOptions} />
    {/if}
  </div>
{/if}

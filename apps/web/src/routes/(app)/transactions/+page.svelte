<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { ArrowLeftRight, Loader2, Plus } from "@lucide/svelte";
  import { newTransactionDefaults } from "@finanzas/shared/transaction-defaults";
  import { parseTransactionFilters } from "@finanzas/shared/transaction-filters";
  import Amount from "#lib/components/shared/Amount.svelte";
  import PageError from "#lib/components/shared/PageError.svelte";
  import PageSkeleton from "#lib/components/shared/PageSkeleton.svelte";
  import RatesNotice from "#lib/components/shared/RatesNotice.svelte";
  import NewTransactionFab from "#lib/components/transactions/NewTransactionFab.svelte";
  import { previousMonth, readPeriod } from "#lib/components/transactions/period.ts";
  import TransactionDialog from "#lib/components/transactions/TransactionDialog.svelte";
  import TransactionFilters from "#lib/components/transactions/TransactionFilters.svelte";
  import TransactionsList from "#lib/components/transactions/TransactionsList.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import { buttonVariants } from "#lib/components/ui/button.ts";
  import { createTransactionFormOptions, createTransactionPages } from "#lib/queries.ts";

  // Lo que no tenga forma válida se ignora (ver @finanzas/shared/search-params)
  const filters = $derived(parseTransactionFilters(page.url.searchParams));
  const period = $derived(readPeriod(filters, page.url.searchParams.get("period") === "all"));
  const list = createTransactionPages(() => ({ ...filters, from: period.from, to: period.to }));
  const options = createTransactionFormOptions();

  const error = $derived(list.error ?? options.error);
  const transactions = $derived(list.data?.pages.flatMap((p) => p.items) ?? []);
  const totals = $derived(list.data?.pages[0].totals);
  const filtered = $derived(
    !!(filters.type || filters.accountId || filters.categoryId || filters.msi || filters.q)
  );
  const earlier = $derived(period.kind === "month" ? previousMonth(period) : null);

  function showEarlier() {
    const url = new URL(page.url.href);
    url.searchParams.set("from", earlier!.from!);
    url.searchParams.set("to", earlier!.to!);
    goto(`${url.pathname}${url.search}`);
  }
</script>

{#if error}
  <PageError what="los movimientos" {error} />
{:else if !list.data || !options.data}
  <PageSkeleton />
{:else}
  {@const formOptions = options.data}
  {@const categories = formOptions.categories ?? []}
  {@const canCreate = formOptions.accounts.length > 0}
  {@const hasAccounts = canCreate || formOptions.archivedAccounts.length > 0}
  <!-- El movimiento nuevo arranca con los filtros activos (cuenta, tipo, categoría) -->
  {@const defaults = newTransactionDefaults(
    filters,
    formOptions.accounts.map((a) => a.id),
    categories
  )}
  <div class="mx-auto max-w-[1136px] space-y-5 px-5 pb-28 pt-6 lg:space-y-7 lg:px-12 lg:pb-14 lg:pt-10">
    <header class="flex min-h-[var(--control)] items-center justify-between gap-4">
      <h1 class="page-title">Movimientos</h1>
      {#if canCreate}
        <TransactionDialog mode="create" options={formOptions} {defaults}>
          {#snippet trigger(props)}
            <Button {...props} class="hidden lg:inline-flex"><Plus class="h-4 w-4" />Nuevo movimiento</Button>
          {/snippet}
        </TransactionDialog>
      {/if}
    </header>

    {#if !hasAccounts}
      {@render empty("Primero agrega una cuenta", "Tus movimientos salen de una cuenta o entran a ella.")}
    {:else}
      <TransactionFilters accounts={formOptions.accounts} archivedAccounts={formOptions.archivedAccounts} {categories} {period} />

      {#if totals && totals.count > 0}
        {@const currency = totals.rates.base}
        <div class="space-y-2" aria-live="polite">
          <p class="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-subtle lg:gap-x-8 lg:text-sm">
            <span>{totals.count} {totals.count === 1 ? "movimiento" : "movimientos"}</span>
            <span>Ingresos <Amount value={totals.income} {currency} sign="always" class="font-semibold text-success" /></span>
            <span>Gastos <Amount value={-totals.expense} {currency} class="font-semibold text-foreground" /></span>
            <span>
              Neto <Amount value={totals.income - totals.expense} {currency} sign="always" class="font-semibold text-foreground" />
            </span>
          </p>
          <RatesNotice rates={totals.rates} />
        </div>
      {/if}

      {#if transactions.length > 0}
        <div class="transition-opacity {list.isPlaceholderData ? 'opacity-60' : ''}">
          <TransactionsList {transactions} {formOptions} />
        </div>
      {:else if filtered}
        {@render empty("Ningún movimiento coincide", "Prueba con otros filtros u otro periodo.")}
      {:else}
        {@render empty(
          "No hay movimientos",
          period.kind === "month" ? `Aún no registras nada en ${period.label.toLowerCase()}.` : "No hay nada en este periodo."
        )}
      {/if}

      <div class="flex justify-center">
        {#if list.hasNextPage}
          <Button variant="outline" onclick={() => list.fetchNextPage()} disabled={list.isFetchingNextPage} class="font-normal">
            {#if list.isFetchingNextPage}<Loader2 class="h-4 w-4 animate-spin" />{/if}
            Cargar días anteriores
          </Button>
        {:else if earlier}
          <Button variant="outline" onclick={showEarlier} class="font-normal">Ver {earlier.label.toLowerCase()}</Button>
        {/if}
      </div>
    {/if}
  </div>
  {#if canCreate}<NewTransactionFab options={formOptions} {defaults} />{/if}
{/if}

{#snippet empty(title: string, text: string)}
  <div class="flex flex-col items-center gap-2 py-14 text-center">
    <div class="mb-2 flex h-14 w-14 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
      <ArrowLeftRight class="h-6 w-6" strokeWidth={1.6} />
    </div>
    <h2 class="text-lg font-semibold">{title}</h2>
    <p class="text-[15px] text-muted-foreground">{text}</p>
    {#if options.data && options.data.accounts.length + options.data.archivedAccounts.length === 0}
      <a href="/accounts/" class={buttonVariants({ class: "mt-3" })}>Ir a Cuentas</a>
    {/if}
  </div>
{/snippet}

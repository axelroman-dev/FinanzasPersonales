<script lang="ts">
  import { ChevronLeft, Plus, Tag } from "@lucide/svelte";
  import { page } from "$app/state";
  import CategoryDetail from "#lib/components/categories/CategoryDetail.svelte";
  import CategoryDialog from "#lib/components/categories/CategoryDialog.svelte";
  import CategoryList from "#lib/components/categories/CategoryList.svelte";
  import type { RootCategory } from "#lib/components/categories/types.ts";
  import Amount from "#lib/components/shared/Amount.svelte";
  import PageError from "#lib/components/shared/PageError.svelte";
  import PageSkeleton from "#lib/components/shared/PageSkeleton.svelte";
  import NewTransactionFab from "#lib/components/transactions/NewTransactionFab.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import { createCategories, createCategoryMonthTotals, createMe, createTransactionFormOptions } from "#lib/queries.ts";

  /**
   * Categorías: en escritorio, la lista y el detalle; en el celular, una u
   * otro según haya una elegida en la URL (?selected=)
   */
  const me = createMe();
  const categories = createCategories();
  const monthTotals = createCategoryMonthTotals();
  // Solo para registrar movimientos: la página no lo espera
  const formOptions = createTransactionFormOptions();

  const error = $derived(me.error ?? categories.error ?? monthTotals.error);

  // Las internas las gestiona el sistema. De mayor a menor en el mes; la API
  // ya las da por nombre
  const tree = $derived.by(() => {
    const summaries = monthTotals.data?.summaries ?? {};
    const total = (c: RootCategory) => summaries[c.id]?.total ?? 0;
    return (categories.data ?? [])
      .filter((c): c is RootCategory => c.kind !== "INTERNAL")
      .sort((a, b) => total(b) - total(a));
  });
  const chosen = $derived(tree.find((c) => c.id === page.url.searchParams.get("selected")));
  const selected = $derived(
    chosen ?? tree.find((c) => !c.hidden && c.kind === "EXPENSE") ?? tree.find((c) => !c.hidden) ?? tree[0]
  );
</script>

{#if error}
  <PageError what="las categorías" {error} />
{:else if !me.data || !categories.data || !monthTotals.data}
  <PageSkeleton />
{:else}
  {@const currency = me.data.primaryCurrency}
  {@const { period, totals } = monthTotals.data}
  {@const monthName = new Date(period.year, period.month - 1, 1).toLocaleDateString("es-MX", { month: "long" })}
  <div class="mx-auto flex max-w-[1136px] flex-col gap-6 px-5 pb-28 pt-6 lg:gap-8 lg:px-12 lg:pb-14 lg:pt-10">
    <header class="flex items-center justify-between gap-4 {chosen ? 'max-lg:hidden' : ''}">
      <div class="flex min-w-0 items-center gap-1">
        <a
          href="/more/"
          aria-label="Volver a Más"
          class="-ml-2.5 flex h-11 w-9 shrink-0 items-center justify-center text-muted-foreground lg:hidden"
        >
          <ChevronLeft class="h-5 w-5" />
        </a>
        <div class="min-w-0">
          <h1 class="page-title">Categorías</h1>
          <p class="mt-1 text-[13px] text-subtle lg:text-sm">
            Gasto de {monthName} · <Amount value={totals.EXPENSE} {currency} class="font-semibold text-foreground" />
          </p>
        </div>
      </div>
      {#if tree.length > 0}
        <CategoryDialog mode="create" parentId={null}>
          {#snippet trigger(props)}
            <Button {...props} variant="outline" aria-label="Nueva categoría" class="shrink-0 max-sm:w-11 max-sm:px-0">
              <Plus class="h-4 w-4" /><span class="max-sm:hidden">Nueva categoría</span>
            </Button>
          {/snippet}
        </CategoryDialog>
      {/if}
    </header>

    {#if selected}
      <div class="lg:grid lg:grid-cols-[270px_minmax(0,1fr)] lg:items-start lg:gap-6 xl:grid-cols-[300px_minmax(0,1fr)] xl:gap-10">
        <div class={chosen ? "max-lg:hidden" : ""}>
          <CategoryList categories={tree} month={monthTotals.data} {selected} {currency} />
        </div>
        <div class={chosen ? "" : "max-lg:hidden"}>
          {#key selected.id}
            <CategoryDetail category={selected} categories={tree} month={monthTotals.data} {currency} />
          {/key}
        </div>
      </div>
    {:else}
      <div class="flex flex-col items-center gap-2 py-14 text-center">
        <div class="mb-2 flex h-14 w-14 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
          <Tag class="h-6 w-6" strokeWidth={1.6} />
        </div>
        <h2 class="text-lg font-semibold">No tienes categorías</h2>
        <p class="text-[15px] text-muted-foreground">Crea categorías para clasificar tus movimientos.</p>
        <CategoryDialog mode="create" parentId={null}>
          {#snippet trigger(props)}
            <Button {...props} class="mt-3"><Plus class="h-4 w-4" />Crear primera categoría</Button>
          {/snippet}
        </CategoryDialog>
      </div>
    {/if}
  </div>
  {#if formOptions.data && formOptions.data.accounts.length > 0}<NewTransactionFab options={formOptions.data} />{/if}
{/if}

<script lang="ts">
  import type { CategoryMonthTotalsDTO } from "@finanzas/api/lib/queries/categories";
  import { cn } from "@finanzas/client/utils";
  import Amount from "#lib/components/shared/Amount.svelte";
  import CategoryIcon from "#lib/components/shared/CategoryIcon.svelte";
  import type { RootCategory } from "./types.ts";

  /** Las categorías principales con lo del mes, de mayor a menor; las ocultas, aparte */
  let {
    categories,
    month,
    selected,
    currency,
  }: {
    categories: RootCategory[];
    month: CategoryMonthTotalsDTO;
    selected: RootCategory;
    currency: string;
  } = $props();

  const visible = $derived(categories.filter((c) => !c.hidden));
  const hidden = $derived(categories.filter((c) => c.hidden));
  const groups = $derived(
    [
      { title: "Gastos", items: visible.filter((c) => c.kind === "EXPENSE") },
      { title: "Ingresos", items: visible.filter((c) => c.kind === "INCOME") },
    ].filter((g) => g.items.length > 0)
  );
  let showHidden = $state(false);
</script>

{#snippet row(cat: RootCategory)}
  {@const isSelected = cat.id === selected.id}
  {@const total = month.summaries[cat.id]?.total ?? 0}
  <a
    href="/categories/?selected={cat.id}"
    aria-current={isSelected ? "true" : undefined}
    class={cn(
      "flex min-h-[60px] items-center gap-3.5 py-2 text-[15px] hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring lg:min-h-[52px] lg:gap-2.5 lg:rounded-lg lg:px-2 xl:gap-3.5 xl:px-3",
      isSelected && "lg:bg-secondary"
    )}
  >
    <CategoryIcon icon={cat.icon} color={cat.color} size="lg" class="rounded-[10px] lg:h-8 lg:w-8 lg:rounded-lg" />
    <span class={cn("min-w-0 flex-1 break-words", isSelected && "lg:font-semibold", cat.hidden && "text-muted-foreground")}>
      {cat.name}
    </span>
    <Amount value={total} {currency} class="shrink-0 {total > 0 ? 'font-semibold' : 'text-subtle'}" />
  </a>
{/snippet}

<nav aria-label="Categorías" class="space-y-6">
  {#each groups as group (group.title)}
    <section>
      <h2 class="pb-2 text-xs font-semibold uppercase tracking-[0.08em] text-subtle lg:px-3">{group.title}</h2>
      <div class="divide-y lg:space-y-0.5 lg:divide-y-0">
        {#each group.items as cat (cat.id)}{@render row(cat)}{/each}
      </div>
    </section>
  {/each}

  {#if hidden.length > 0}
    <section>
      <button
        type="button"
        aria-expanded={showHidden}
        onclick={() => (showHidden = !showHidden)}
        class="flex min-h-[52px] w-full items-center gap-3.5 rounded-lg text-left text-[15px] text-subtle hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring lg:px-3"
      >
        <span class="h-10 w-10 shrink-0 rounded-[10px] border border-dashed lg:h-8 lg:w-8 lg:rounded-lg"></span>
        <span class="flex-1">{hidden.length === 1 ? "1 oculta" : `${hidden.length} ocultas`}</span>
        <span>{showHidden ? "Cerrar" : "Mostrar"}</span>
      </button>
      {#if showHidden}
        <p class="pb-2 text-[13px] text-subtle lg:px-3">
          No salen al registrar movimientos. Los que ya tienen siguen contando en tus totales y reportes.
        </p>
        <div class="divide-y lg:space-y-0.5 lg:divide-y-0">
          {#each hidden as cat (cat.id)}{@render row(cat)}{/each}
        </div>
      {/if}
    </section>
  {/if}
</nav>

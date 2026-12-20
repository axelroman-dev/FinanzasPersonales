<script lang="ts">
  import { ChevronRight } from "@lucide/svelte";
  import type { CategoryTotal } from "@finanzas/api/lib/categories";
  import DonutChart from "#lib/components/charts/DonutChart.svelte";
  import { formatMoney } from "#lib/money.ts";
  import { splitTop } from "./range.ts";

  /**
   * Gastos o ingresos por categoría: la dona y su tabla. Las categorías se
   * despliegan en subcategorías, y las más chicas van juntas en «Resto».
   */
  let {
    title,
    type,
    items,
    emptyText,
    currency,
    from,
    to,
  }: {
    title: string;
    type: "EXPENSE" | "INCOME";
    items: CategoryTotal[];
    emptyText: string;
    currency: string;
    from: string;
    to: string;
  } = $props();

  const REST_COLOR = "rgb(var(--subtle))";
  const colorOf = (item: CategoryTotal) => item.color ?? REST_COLOR;

  const id = $props.id();
  const total = $derived(items.reduce((s, i) => s + i.total, 0));
  const split = $derived(splitTop(items));
  const restTotal = $derived(split.rest.reduce((s, i) => s + i.total, 0));
  const restNames = $derived(
    new Intl.ListFormat("es", { type: "conjunction" }).format(split.rest.map((i) => i.categoryName))
  );
  // La barra más larga es la mayor, que puede ser «Resto»
  const largest = $derived(Math.max(restTotal, ...items.map((i) => i.total)));
  const percent = (value: number) => `${total > 0 ? ((value / total) * 100).toFixed(1) : "0.0"}%`;

  /** Los movimientos de la categoría en este periodo; null si no se pueden filtrar */
  const movements = (item: CategoryTotal) =>
    item.categoryId === "__uncategorized__"
      ? null
      : `/transactions/?${new URLSearchParams({ categoryId: item.categoryId, type, from, to })}`;

  const columns =
    "grid grid-cols-[minmax(0,1fr)_auto] items-center min-[360px]:grid-cols-[minmax(0,1fr)_3rem_minmax(6.5rem,auto)] gap-x-3 xl:grid-cols-[minmax(0,1fr)_3.5rem_8.5rem_10rem] xl:gap-x-4";
  const head = "text-xs font-semibold uppercase tracking-[0.08em] text-subtle";
  const summary =
    "min-h-[52px] cursor-pointer list-none py-2.5 hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [&::-webkit-details-marker]:hidden";
  const link = "inline-flex min-h-9 items-center text-[13px] text-primary hover:underline";
</script>

{#snippet cells(name: string, extra: string, color: string, value: number, expandable: boolean)}
  <span class="flex min-w-0 items-center gap-2.5 text-[15px] xl:gap-3.5">
    <span class="h-2.5 w-2.5 shrink-0 rounded-[3px]" style:background-color={color}></span>
    <span class="min-w-0 break-words">
      <span class="font-medium">{name}</span>{#if extra}<span class="hidden text-muted-foreground sm:inline">{" "}· {extra}</span>{/if}
    </span>
    {#if expandable}<ChevronRight class="chevron h-3.5 w-3.5 shrink-0 text-subtle transition-transform" aria-hidden="true" />{/if}
  </span>
  <span class="text-right text-[13px] tabular-nums text-muted-foreground max-[359px]:hidden xl:text-[15px]">{percent(value)}</span>
  <span class="text-right text-[15px] font-semibold tabular-nums">{formatMoney(value, currency)}</span>
  <span class="col-span-full mt-2 h-1 overflow-hidden rounded-full bg-secondary xl:col-span-1 xl:mt-0">
    <span
      class="block h-full rounded-full"
      style:background-color={color}
      style:width="{largest > 0 ? (value / largest) * 100 : 0}%"
    ></span>
  </span>
{/snippet}

{#snippet category(item: CategoryTotal)}
  {@const href = movements(item)}
  {@const count = `${item.count} ${item.count === 1 ? "movimiento" : "movimientos"}`}
  {#if href}
    <details>
      <summary class="{columns} {summary}">{@render cells(item.categoryName, "", colorOf(item), item.total, true)}</summary>
      <div class="pb-2 pl-5 xl:pl-6">
        <!-- Una sola fila «Sin subcategoría» repetiría el total -->
        {#if item.children.some((c) => !c.isRootOnly)}
          <ul>
            {#each item.children as child (child.categoryId)}
              <li class="{columns} min-h-9 text-sm text-muted-foreground">
                <span class="min-w-0 break-words {child.isRootOnly ? 'italic' : ''}">{child.categoryName}</span>
                <span class="text-right text-[13px] tabular-nums max-[359px]:hidden xl:text-sm">{percent(child.total)}</span>
                <span class="text-right tabular-nums">{formatMoney(child.total, currency)}</span>
              </li>
            {/each}
          </ul>
        {/if}
        <a {href} class={link} aria-label="Ver {count} de {item.categoryName}">Ver {count}</a>
      </div>
    </details>
  {:else}
    <div class="{columns} min-h-[52px] py-2.5">{@render cells(item.categoryName, "", colorOf(item), item.total, false)}</div>
  {/if}
{/snippet}

<section aria-labelledby={id} class="lg:flex lg:gap-10 xl:gap-16">
  <div class="lg:w-52 lg:shrink-0">
    <h2 {id} class="text-[17px] font-semibold">{title}</h2>
    {#if items.length > 0}
      <div class="py-6">
        <DonutChart
          label={title}
          note={items.length === 1 ? "en 1 categoría" : `en ${items.length} categorías`}
          {currency}
          slices={[
            ...split.top.map((i) => ({ id: i.categoryId, name: i.categoryName, color: colorOf(i), total: i.total })),
            ...(split.rest.length > 0 ? [{ id: "rest", name: "Resto", color: REST_COLOR, total: restTotal }] : []),
          ]}
        />
      </div>
    {/if}
  </div>

  <div class="min-w-0 flex-1">
    {#if items.length === 0}
      <p class="py-3 text-[15px] text-muted-foreground lg:py-0">{emptyText}</p>
    {:else}
      <div aria-hidden="true" class="{columns} hidden border-b pb-2.5 xl:grid">
        <span class="{head} pl-6">Categoría</span>
        <span class="{head} text-right">%</span>
        <span class="{head} text-right">Monto</span>
      </div>
      <div class="divide-y">
        {#each split.top as item (item.categoryId)}{@render category(item)}{/each}
        {#if split.rest.length > 0}
          <details>
            <summary class="{columns} {summary}">{@render cells("Resto", restNames, REST_COLOR, restTotal, true)}</summary>
            <div class="divide-y border-t pl-5 xl:pl-6">
              {#each split.rest as item (item.categoryId)}{@render category(item)}{/each}
            </div>
          </details>
        {/if}
      </div>
    {/if}
  </div>
</section>

<style>
  /* Solo el de su propia fila: «Resto» contiene otras que también se abren */
  details[open] > summary :global(.chevron) {
    transform: rotate(90deg);
  }
</style>

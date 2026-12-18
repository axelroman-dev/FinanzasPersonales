<script lang="ts">
  import { ChevronRight } from "@lucide/svelte";
  import type { CategoryTotal } from "@finanzas/api/lib/categories";
  import { formatCurrency } from "@finanzas/client/utils";
  import DonutChart from "#lib/components/charts/DonutChart.svelte";
  import Card from "#lib/components/ui/Card.svelte";
  import Progress from "#lib/components/ui/Progress.svelte";

  /** Desglose por categoría con su dona, y las subcategorías desplegables */
  let {
    title,
    items,
    emptyText,
    negative,
    currency,
  }: { title: string; items: CategoryTotal[]; emptyText: string; negative: boolean; currency: string } = $props();

  const amountColor = $derived(negative ? "text-red-400" : "text-emerald-400");
  const total = $derived(items.reduce((s, i) => s + i.total, 0));
  const hasChart = $derived(items.length > 0);
</script>

{#snippet row(item: CategoryTotal)}
  <div class="space-y-1.5">
    <div class="flex items-baseline justify-between gap-2">
      <div class="flex items-center gap-2 min-w-0">
        <span class="h-2.5 w-2.5 rounded-full shrink-0" style:background-color={item.color ?? "#71717a"}></span>
        <span class="text-sm font-medium truncate">{item.categoryName}</span>
        <span class="text-xs text-muted-foreground">({item.count})</span>
      </div>
      <div class="text-right shrink-0">
        <span class="text-sm font-semibold tabular-nums {amountColor}">{formatCurrency(item.total, currency)}</span><span class="text-xs text-muted-foreground ml-2">{item.percent.toFixed(1)}%</span>
      </div>
    </div>
    <!-- Con gráfica, la barra lleva el color de la categoría para relacionarla con su rebanada -->
    <Progress
      value={item.percent}
      indicatorClass={negative ? "bg-red-500" : "bg-emerald-500"}
      indicatorColor={hasChart ? (item.color ?? undefined) : undefined}
    />
  </div>
{/snippet}

<Card>
  <div class="flex flex-col space-y-1.5 p-6">
    <div class="text-lg font-semibold leading-none tracking-tight">{title}</div>
  </div>
  <div class="p-6 pt-0 space-y-4">
    {#if hasChart}
      <div class="pb-2">
        <DonutChart
          items={items.map((e) => ({ id: e.categoryId, name: e.categoryName, color: e.color, total: e.total }))}
          {total}
          {currency}
        />
      </div>
    {/if}
    {#if items.length === 0}
      <p class="text-sm text-muted-foreground py-4">{emptyText}</p>
    {:else}
      {#each items as item (item.categoryId)}
        <!-- Solo se despliega si hay subcategorías: una sola fila «Sin subcategoría» repetiría el total -->
        {#if !item.children.some((c) => !c.isRootOnly)}
          <div>{@render row(item)}</div>
        {:else}
          <details class="group" open>
            <summary class="flex cursor-pointer list-none items-start gap-1 [&::-webkit-details-marker]:hidden">
              <ChevronRight
                class="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
              />
              <div class="min-w-0 flex-1">{@render row(item)}</div>
            </summary>
            <ul class="mt-2 ml-5 space-y-1.5 border-l pl-3">
              {#each item.children as child (child.categoryId)}
                <li class="flex items-baseline justify-between gap-2">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="h-2 w-2 rounded-full shrink-0" style:background-color={child.color ?? "#71717a"}></span>
                    <span class="text-sm truncate {child.isRootOnly ? 'italic text-muted-foreground' : ''}">
                      {child.categoryName}
                    </span>
                    <span class="text-xs text-muted-foreground">({child.count})</span>
                  </div>
                  <div class="text-right shrink-0">
                    <span class="text-sm tabular-nums">{formatCurrency(child.total, currency)}</span><span class="text-xs text-muted-foreground ml-2">{child.percent.toFixed(1)}%</span>
                  </div>
                </li>
              {/each}
            </ul>
          </details>
        {/if}
      {/each}
    {/if}
  </div>
</Card>

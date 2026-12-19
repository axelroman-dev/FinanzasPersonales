<script lang="ts">
  import { Plus } from "@lucide/svelte";
  import { CATEGORY_KIND_LABEL } from "@finanzas/client/category-kind";
  import { cn, formatCurrency } from "@finanzas/client/utils";
  import CategoryIcon from "#lib/components/shared/CategoryIcon.svelte";
  import Badge from "#lib/components/ui/Badge.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import Card from "#lib/components/ui/Card.svelte";
  import CategoryDialog from "./CategoryDialog.svelte";
  import CategoryMenu from "./CategoryMenu.svelte";
  import SubcategoryRow from "./SubcategoryRow.svelte";
  import type { SelectedCategory, Subcategory, SubcategoryStat } from "./types.ts";

  let {
    category,
    subcategories,
    monthlyStats,
    currency,
  }: {
    category: SelectedCategory;
    subcategories: Subcategory[];
    monthlyStats: SubcategoryStat[];
    /** Moneda principal: los totales ya vienen convertidos */
    currency: string;
  } = $props();

  // Stats por subcategoría para mostrar el gasto del mes
  const statsById = $derived(new Map(monthlyStats.map((s) => [s.subcategoryId, s])));
  const monthTotal = $derived(
    monthlyStats.reduce((sum, s) => sum + (s.byType.EXPENSE ?? 0) + (s.byType.INCOME ?? 0), 0)
  );
  const totalMovements = $derived(monthlyStats.reduce((sum, s) => sum + s.count, 0));
  const usedSubs = $derived(subcategories.filter((s) => s.usageCount > 0).length);
  const isExpense = $derived(category.kind === "EXPENSE");
  const monthLabel = $derived(isExpense ? "Gasto del mes" : "Ingreso del mes");
  const kpis = $derived([
    {
      class: "col-span-2 lg:col-span-1",
      label: monthLabel,
      value: formatCurrency(monthTotal, currency),
      color: isExpense ? "text-destructive" : "text-success",
    },
    { label: "Movimientos del mes", value: totalMovements.toString() },
    { label: "Subcategorías", value: `${subcategories.length}`, sublabel: `${usedSubs} con uso` },
  ]);
</script>

<Card>
  <div class="flex flex-col space-y-1.5 p-4 sm:p-6">
    <div class="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between lg:gap-4">
      <div class="flex items-center gap-3 min-w-0">
        <CategoryIcon icon={category.icon} color={category.color} size="lg" />
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <div class="text-lg font-semibold leading-none tracking-tight truncate">{category.name}</div>
            <Badge variant={isExpense ? "destructive" : "success"} class="text-[10px]">
              {CATEGORY_KIND_LABEL[category.kind]}
            </Badge>
          </div>
          <div class="text-sm text-muted-foreground">
            {subcategories.length} subcategoría{subcategories.length === 1 ? "" : "s"} · {usedSubs} en uso
          </div>
        </div>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <CategoryDialog mode="create" parentId={category.id} parent={category}>
          {#snippet trigger(props)}
            <Button {...props} size="sm" class="flex-1 lg:flex-none"><Plus class="h-4 w-4" />Nueva subcategoría</Button>
          {/snippet}
        </CategoryDialog>
        <CategoryMenu {category} subcategoryCount={subcategories.length} />
      </div>
    </div>

    <!-- KPIs -->
    <div class="grid grid-cols-2 lg:grid-cols-3 gap-3 pt-4">
      {#each kpis as kpi (kpi.label)}
        <div class={cn("rounded-md border bg-card p-3 space-y-1", kpi.class)}>
          <p class="text-xs text-muted-foreground">{kpi.label}</p>
          <p class={cn("text-lg font-bold tabular-nums break-words", kpi.color)}>{kpi.value}</p>
          {#if kpi.sublabel}<p class="text-xs text-muted-foreground">{kpi.sublabel}</p>{/if}
        </div>
      {/each}
    </div>
  </div>

  <div class="p-4 pt-0 sm:p-6 sm:pt-0">
    {#if subcategories.length === 0}
      <div class="rounded-md border border-dashed p-8 text-center">
        <p class="text-sm text-muted-foreground mb-1">{category.name} aún no tiene subcategorías</p>
        <p class="text-xs text-muted-foreground mb-3">
          Los movimientos se asignan a una subcategoría; la categoría solo las agrupa
        </p>
        <CategoryDialog mode="create" parentId={category.id} parent={category}>
          {#snippet trigger(props)}
            <Button {...props} size="sm" variant="outline"><Plus class="h-4 w-4" />Crear primera subcategoría</Button>
          {/snippet}
        </CategoryDialog>
      </div>
    {:else}
      <div class="overflow-x-auto rounded-md border">
        <table class="w-full">
          <thead>
            <tr class="border-b text-left text-xs font-medium text-muted-foreground">
              <th class="px-3 py-2.5 sm:px-4">Subcategoría</th>
              <th class="hidden px-4 py-2.5 text-right lg:table-cell">Movimientos</th>
              <th class="px-3 py-2.5 text-right sm:px-4">{monthLabel}</th>
              <th class="hidden px-4 py-2.5 text-right lg:table-cell">Uso total</th>
              <th class="w-10 px-1 py-2.5 sm:w-12 sm:px-4"></th>
            </tr>
          </thead>
          <tbody>
            {#each subcategories as sub (sub.id)}
              <SubcategoryRow {sub} stat={statsById.get(sub.id)} {category} {currency} />
            {/each}
          </tbody>
          {#if monthlyStats.length > 0}
            <tfoot>
              <tr class="border-t bg-secondary/30 font-medium">
                <td class="px-3 py-2.5 text-sm sm:px-4">Total del mes</td>
                <td class="hidden px-4 py-2.5 text-sm text-right tabular-nums lg:table-cell">{totalMovements}</td>
                <td
                  class={cn(
                    "px-3 py-2.5 text-sm text-right tabular-nums font-semibold sm:px-4",
                    isExpense ? "text-destructive" : "text-success"
                  )}
                >
                  {formatCurrency(monthTotal, currency)}
                </td>
                <td class="hidden lg:table-cell"></td>
                <td></td>
              </tr>
            </tfoot>
          {/if}
        </table>
      </div>
    {/if}
  </div>
</Card>

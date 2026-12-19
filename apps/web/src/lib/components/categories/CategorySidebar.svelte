<script lang="ts">
  import { cn, formatCurrency } from "@finanzas/client/utils";
  import CategoryIcon from "#lib/components/shared/CategoryIcon.svelte";
  import Badge from "#lib/components/ui/Badge.svelte";
  import MobilePicker from "./MobilePicker.svelte";
  import type { CatNode } from "./types.ts";

  let {
    categories,
    selectedId,
    monthlyTotals,
    currency,
  }: {
    categories: CatNode[];
    selectedId: string | null;
    /** Total del mes por categoría raíz */
    monthlyTotals: Record<string, number>;
    /** Moneda principal: los totales ya vienen convertidos */
    currency: string;
  } = $props();

  const expenses = $derived(categories.filter((c) => c.kind === "EXPENSE"));
  const incomes = $derived(categories.filter((c) => c.kind === "INCOME"));
  const groups = $derived([
    { title: "Gastos", variant: "destructive" as const, items: expenses },
    { title: "Ingresos", variant: "success" as const, items: incomes },
  ]);
</script>

<MobilePicker {expenses} {incomes} {selectedId} />
<div class="hidden space-y-6 xl:block">
  {#each groups as group (group.title)}
    {#if group.items.length > 0}
      <div class="space-y-2">
        <div class="flex items-center gap-2 px-1">
          <Badge variant={group.variant} class="text-xs">{group.title}</Badge>
          <span class="text-xs text-muted-foreground tabular-nums">{group.items.length}</span>
        </div>
        <div class="space-y-1">
          {#each group.items as cat (cat.id)}
            {@const isSelected = cat.id === selectedId}
            {@const total = monthlyTotals[cat.id] ?? 0}
            <a
              href={`/categories/?selected=${cat.id}`}
              class={cn(
                "flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors group",
                isSelected
                  ? "bg-secondary text-foreground"
                  : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
              )}
            >
              <CategoryIcon icon={cat.icon} color={cat.color} size="sm" />
              <span class="font-medium flex-1 truncate">{cat.name}</span>
              {#if total > 0}
                <span
                  class={cn("text-xs tabular-nums", group.variant === "destructive" ? "text-destructive" : "text-success")}
                >
                  {formatCurrency(total, currency)}
                </span>
              {/if}
              {#if cat.children.length > 0}
                <span class="text-xs text-muted-foreground tabular-nums">{cat.children.length}</span>
              {/if}
            </a>
          {/each}
        </div>
      </div>
    {/if}
  {/each}
</div>

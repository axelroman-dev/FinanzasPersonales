<script lang="ts">
  import { formatCurrency } from "@finanzas/client/utils";
  import { dayLabel, dayTotals, type Tx } from "./tx.ts";

  let { date, items }: { date: Date; items: Tx[] } = $props();
  const totals = $derived(dayTotals(items));
</script>

<!-- A la derecha, alineado con la columna de montos (deja libre la de acciones) -->
<div
  class="flex items-center justify-between gap-3 bg-secondary/40 py-1.5 pl-3 pr-[52px] text-xs font-medium text-muted-foreground lg:px-4 lg:pr-16"
>
  <span>{dayLabel(date)}</span>
  {#if totals.length > 0}
    <span class="flex flex-wrap justify-end gap-x-3 tabular-nums">
      {#each totals as { currency, expense, income } (currency)}
        {#if expense > 0}<span class="text-red-400">−{formatCurrency(expense, currency)}</span>{/if}
        {#if income > 0}<span class="text-emerald-400">+{formatCurrency(income, currency)}</span>{/if}
      {/each}
    </span>
  {/if}
</div>

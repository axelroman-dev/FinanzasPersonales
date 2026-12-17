<script lang="ts">
  import { formatCurrency, formatTime } from "@finanzas/client/utils";
  import Card from "#lib/components/ui/Card.svelte";
  import DayDivider from "./DayDivider.svelte";
  import OriginalAmount from "./OriginalAmount.svelte";
  import RowActions from "./RowActions.svelte";
  import TxIcon from "./TxIcon.svelte";
  import TxTags from "./TxTags.svelte";
  import { groupByDay, txVisuals, type Tx } from "./tx.ts";
  import type { TransactionFormOptions } from "./types.ts";

  let { transactions, formOptions }: { transactions: Tx[]; formOptions: TransactionFormOptions } = $props();
  const days = $derived(groupByDay(transactions));
</script>

<!-- Móvil y tablet: tarjetas; la tabla de 6 columnas no cabe sin scroll horizontal -->
<Card class="divide-y overflow-hidden lg:hidden">
  {#each days as day (day.key)}
    <DayDivider date={day.date} items={day.items} />
    {#each day.items as tx (tx.id)}
      {@const { color, sign, label } = txVisuals(tx)}
      <div class="flex gap-3 p-3">
        <TxIcon {tx} class="mt-0.5" />
        <div class="min-w-0 flex-1 space-y-1">
          <div class="flex items-start justify-between gap-2">
            <p class="min-w-0 break-words text-sm font-medium">{tx.description}</p>
            <p class={`shrink-0 text-sm font-semibold tabular-nums ${color}`}>
              {sign}{formatCurrency(tx.amount, tx.currency)}
              <OriginalAmount {tx} />
            </p>
          </div>
          <p class="text-xs text-muted-foreground">
            {formatTime(tx.date)} · {tx.accountName}{#if tx.transferAccountName}&nbsp;→ {tx.transferAccountName}{/if}{#if tx.isAdjustment || tx.isCardPayment}&nbsp;· {label}{/if}
          </p>
          <TxTags {tx} />
        </div>
        <!-- Ancho fijo: los montos quedan alineados aunque no haya acción -->
        <div class="-mr-1 w-8 shrink-0 self-center">
          <RowActions {tx} {formOptions} />
        </div>
      </div>
    {/each}
  {/each}
</Card>

<Card class="hidden lg:block">
  <div class="overflow-x-auto">
    <table class="w-full">
      <thead>
        <tr class="border-b text-left text-xs font-medium text-muted-foreground">
          <th class="px-4 py-3">Hora</th>
          <th class="px-4 py-3">Descripción</th>
          <th class="px-4 py-3">Cuenta</th>
          <th class="px-4 py-3">Tipo</th>
          <th class="px-4 py-3 text-right">Monto</th>
          <th class="px-2 py-3 w-12"></th>
        </tr>
      </thead>
      <tbody>
        {#each days as day (day.key)}
          <tr class="border-b">
            <td colspan={6} class="p-0"><DayDivider date={day.date} items={day.items} /></td>
          </tr>
          {#each day.items as tx (tx.id)}
            {@const { color, sign, label } = txVisuals(tx)}
            <tr class="border-b last:border-0 hover:bg-secondary/30">
              <td class="px-4 py-3 text-sm tabular-nums text-muted-foreground whitespace-nowrap">
                {formatTime(tx.date)}
              </td>
              <td class="px-4 py-3">
                <div class="flex items-center gap-3">
                  <TxIcon {tx} />
                  <div>
                    <p class="text-sm font-medium">{tx.description}</p>
                    <TxTags {tx} class="mt-0.5" />
                  </div>
                </div>
              </td>
              <td class="px-4 py-3 text-sm text-muted-foreground whitespace-nowrap">
                {tx.accountName}
                {#if tx.transferAccountName}<span class="text-xs"> → {tx.transferAccountName}</span>{/if}
              </td>
              <td class="px-4 py-3 text-sm whitespace-nowrap">{label}</td>
              <td class={`px-4 py-3 text-sm font-semibold text-right tabular-nums ${color}`}>
                {sign}{formatCurrency(tx.amount, tx.currency)}
                <OriginalAmount {tx} />
              </td>
              <td class="px-2 py-3 text-right"><RowActions {tx} {formOptions} /></td>
            </tr>
          {/each}
        {/each}
      </tbody>
    </table>
  </div>
</Card>

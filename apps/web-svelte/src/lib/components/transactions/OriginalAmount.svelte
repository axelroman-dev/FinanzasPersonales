<script lang="ts">
  import { formatCurrency } from "@finanzas/client/utils";
  import type { Tx } from "./tx.ts";

  /** "20.00 USD × 17.8542" bajo un cobro convertido de otra moneda */
  let { tx }: { tx: Tx } = $props();
</script>

{#if tx.original}
  <span class="block text-xs font-normal text-muted-foreground" title="Convertido con el tipo de cambio del día del cobro">
    {formatCurrency(tx.original.amount, tx.original.currency)}{tx.original.rate
      ? ` × ${tx.original.rate.toFixed(4)}`
      : ""}
  </span>
{/if}

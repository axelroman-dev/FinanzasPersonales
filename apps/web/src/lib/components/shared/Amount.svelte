<script lang="ts">
  import { moneyParts } from "#lib/money.ts";

  /** Un monto, con los centavos aparte para poder atenuarlos u ocultarlos */
  let {
    value,
    currency,
    sign = "auto",
    class: className = "",
    centsClass = "",
  }: {
    value: number;
    currency: string;
    sign?: "auto" | "always";
    class?: string;
    centsClass?: string;
  } = $props();

  const parts = $derived(moneyParts(value, currency, sign));
</script>

<span class="tabular-nums {className}">{parts.whole}<span class={centsClass}>{parts.cents}</span></span>

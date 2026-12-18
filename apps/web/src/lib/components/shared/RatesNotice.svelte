<script lang="ts">
  import type { RatesInfo } from "@finanzas/shared/converter";
  import { formatDate } from "@finanzas/client/utils";

  /**
   * Nota bajo los totales cuando hay cuentas en monedas secundarias: de cuándo
   * es el tipo de cambio y qué monedas no se pudieron convertir. Recibe el
   * convertidor (ya usado para los totales) o lo que manda la API.
   */
  let { rates }: { rates: RatesInfo } = $props();
  const missing = $derived([...rates.missing]);
</script>

{#if rates.fetchedAt || missing.length > 0}
  <p class="text-xs text-muted-foreground">
    Totales en {rates.base}{#if rates.fetchedAt}
      {" "}al tipo de cambio de {rates.provider} del {formatDate(rates.fetchedAt)}{/if}.
    {#if missing.length > 0}
      <span class="text-amber-400">
        Sin tipo de cambio para {missing.join(", ")}: no se incluye en los totales.
      </span>
    {/if}
  </p>
{/if}

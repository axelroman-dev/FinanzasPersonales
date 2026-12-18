<script lang="ts">
  import { cn } from "@finanzas/client/utils";
  import CategoryIcon from "#lib/components/shared/CategoryIcon.svelte";
  import { txVisuals, type Tx } from "./tx.ts";

  /**
   * Icono del movimiento: el de su categoría si tiene una; si no (o si es una
   * transferencia o un ajuste), el de su tipo.
   */
  let { tx, class: className }: { tx: Tx; class?: string } = $props();
  const visuals = $derived(txVisuals(tx));
</script>

{#if tx.categoryName && !tx.isAdjustment && (tx.type !== "TRANSFER" || tx.isCardPayment)}
  <CategoryIcon icon={tx.categoryIcon} color={tx.categoryColor} class={className} />
{:else}
  <div class={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary", className)}>
    <visuals.Icon class={`h-4 w-4 ${visuals.color}`} />
  </div>
{/if}

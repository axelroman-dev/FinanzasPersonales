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
  <CategoryIcon icon={tx.categoryIcon} color={tx.categoryColor} size="lg" class={cn("rounded-lg lg:h-9 lg:w-9", className)} />
{:else}
  <div class={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary lg:h-9 lg:w-9", className)}>
    <visuals.Icon class={`h-[18px] w-[18px] ${visuals.color}`} />
  </div>
{/if}

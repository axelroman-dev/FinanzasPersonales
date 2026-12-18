<script lang="ts">
  import { cn } from "@finanzas/client/utils";
  import Badge from "#lib/components/ui/Badge.svelte";
  import AttachmentsViewer from "./AttachmentsViewer.svelte";
  import type { Tx } from "./tx.ts";

  /** Categoría, MSI, suscripción y recibos del movimiento */
  let { tx, class: className }: { tx: Tx; class?: string } = $props();
</script>

{#if tx.categoryName || tx.category || tx.isMsi || tx.subscriptionName || tx.attachmentCount > 0}
  <div class={cn("flex items-center gap-1 flex-wrap", className)}>
    {#if tx.categoryName}
      <span
        class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs"
        style:background-color={tx.categoryColor ? `${tx.categoryColor}20` : undefined}
        style:color={tx.categoryColor ?? undefined}
        style:border-color={tx.categoryColor ? `${tx.categoryColor}50` : undefined}
      >
        <span class="h-1.5 w-1.5 rounded-full" style:background-color={tx.categoryColor ?? "#71717a"}></span>
        {tx.categoryName}
      </span>
    {/if}
    {#if tx.category && !tx.categoryName}
      <Badge variant="secondary" class="text-xs">{tx.category}</Badge>
    {/if}
    {#if tx.isMsi}
      <Badge variant={tx.msiParentId ? "outline" : "warning"} class="text-xs">MSI {tx.msiInstallments}x</Badge>
    {/if}
    {#if tx.subscriptionName}
      <Badge variant="secondary" class="text-xs" title={tx.subscriptionName}>
        <!-- El cobro se registra con el nombre como descripción; solo se repite si el usuario la cambió -->
        Suscripción{tx.description !== tx.subscriptionName ? ` · ${tx.subscriptionName}` : ""}
      </Badge>
    {/if}
    {#if tx.attachmentCount > 0}
      <AttachmentsViewer transactionId={tx.id} description={tx.description} count={tx.attachmentCount} />
    {/if}
  </div>
{/if}

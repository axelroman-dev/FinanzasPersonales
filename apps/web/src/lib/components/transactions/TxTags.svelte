<script lang="ts">
  import { cn, formatCurrency } from "@finanzas/client/utils";
  import AttachmentsViewer from "./AttachmentsViewer.svelte";
  import type { Tx } from "./tx.ts";

  /** MSI, suscripción y recibos del movimiento */
  let { tx, class: className }: { tx: Tx; class?: string } = $props();
  const pill = "inline-flex h-[22px] items-center whitespace-nowrap rounded-full px-2 text-xs";
</script>

{#if tx.isMsi || tx.subscriptionName || tx.attachmentCount > 0}
  <div class={cn("flex flex-wrap items-center gap-1.5", className)}>
    {#if tx.msiParentId}
      <span class="{pill} border text-subtle" title="La compra ya se contó completa: la mensualidad no suma a los gastos">
        <!-- "Mensualidad 1/6": el nombre de la fila puede salir cortado -->
        {tx.description.match(/Mensualidad \d+\/\d+$/)?.[0] ?? "Mensualidad"}
      </span>
    {:else if tx.isMsi && tx.msiInstallments}
      <span class="{pill} bg-primary-soft text-primary">
        {tx.msiInstallments} MSI · {formatCurrency(tx.amount / tx.msiInstallments, tx.currency)}/mes
      </span>
    {/if}
    {#if tx.subscriptionName}
      <span class="{pill} border text-subtle" title={tx.subscriptionName}>
        <!-- El cobro se registra con el nombre como descripción; solo se repite si el usuario la cambió -->
        Suscripción{tx.description !== tx.subscriptionName ? ` · ${tx.subscriptionName}` : ""}
      </span>
    {/if}
    {#if tx.attachmentCount > 0}
      <!-- Encima del botón que cubre la fila -->
      <span class="relative z-10">
        <AttachmentsViewer transactionId={tx.id} description={tx.description} count={tx.attachmentCount} />
      </span>
    {/if}
  </div>
{/if}

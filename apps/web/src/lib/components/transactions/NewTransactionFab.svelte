<script lang="ts">
  import { Plus } from "@lucide/svelte";
  import type { NewTransactionDefaults } from "@finanzas/shared/transaction-defaults";
  import TransactionDialog from "./TransactionDialog.svelte";
  import type { TransactionFormOptions } from "./types.ts";

  /**
   * Botón flotante «Nuevo movimiento» del celular. Se esconde al bajar, para
   * no tapar los montos, y vuelve al subir. La página debe dejar espacio al
   * final (pb-28) para que tampoco tape lo último.
   */
  let { options, defaults }: { options: TransactionFormOptions; defaults?: NewTransactionDefaults } = $props();

  let hidden = $state(false);
  let lastY = 0;

  function onscroll() {
    const y = Math.max(window.scrollY, 0);
    // Se ignoran los movimientos mínimos del dedo
    if (Math.abs(y - lastY) < 8) return;
    hidden = y > lastY;
    lastY = y;
  }
</script>

<svelte:window {onscroll} />

<TransactionDialog mode="create" {options} {defaults}>
  {#snippet trigger(props)}
    <button
      {...props}
      type="button"
      aria-label="Nuevo movimiento"
      class="fixed bottom-[calc(var(--tab-bar)+var(--safe-bottom)+1.25rem)] right-[calc(var(--safe-right)+1.25rem)] z-30 flex h-14 w-14 items-center justify-center rounded-xl bg-primary text-primary-foreground transition duration-200 focus-visible:translate-y-0 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none lg:hidden {hidden
        ? 'pointer-events-none translate-y-6 opacity-0'
        : ''}"
    >
      <Plus class="h-6 w-6" />
    </button>
  {/snippet}
</TransactionDialog>

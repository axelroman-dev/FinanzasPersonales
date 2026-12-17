<script lang="ts">
  import type { Snippet } from "svelte";
  import { Dialog } from "bits-ui";
  import type { NewTransactionDefaults } from "@finanzas/shared/transaction-defaults";
  import TransactionForm from "./TransactionForm.svelte";
  import type { EditableTransaction, TransactionFormOptions } from "./types.ts";

  /** Botón (`trigger`) que abre el formulario para crear o editar un movimiento */
  let {
    mode,
    options,
    transaction,
    defaults,
    trigger,
  }: {
    mode: "create" | "edit";
    options: TransactionFormOptions;
    transaction?: EditableTransaction;
    defaults?: NewTransactionDefaults;
    trigger: Snippet<[Record<string, unknown>]>;
  } = $props();

  let open = $state(false);
</script>

<Dialog.Root bind:open>
  <Dialog.Trigger>
    {#snippet child({ props })}
      {@render trigger(props)}
    {/snippet}
  </Dialog.Trigger>
  {#if open}
    <TransactionForm
      {mode}
      {options}
      {transaction}
      {defaults}
      onClose={() => (open = false)}
      onSaved={() => (open = false)}
    />
  {/if}
</Dialog.Root>

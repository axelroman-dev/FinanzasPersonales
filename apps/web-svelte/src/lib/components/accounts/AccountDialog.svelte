<script lang="ts">
  import type { Snippet } from "svelte";
  import { Dialog } from "bits-ui";
  import type { AccountDTO } from "@finanzas/api/lib/queries/accounts";
  import { useRefreshData } from "#lib/queries.ts";
  import AccountForm from "./AccountForm.svelte";

  /** Botón (`trigger`) que abre el formulario para crear o editar una cuenta */
  let {
    mode,
    account,
    currencies,
    trigger,
  }: {
    mode: "create" | "edit";
    account?: AccountDTO;
    currencies: string[];
    trigger: Snippet<[Record<string, unknown>]>;
  } = $props();

  let open = $state(false);
  const refreshData = useRefreshData();
</script>

<Dialog.Root bind:open>
  <Dialog.Trigger>
    {#snippet child({ props })}
      {@render trigger(props)}
    {/snippet}
  </Dialog.Trigger>
  {#if open}
    <AccountForm
      {mode}
      {account}
      {currencies}
      onClose={() => (open = false)}
      onSaved={() => {
        open = false;
        refreshData();
      }}
    />
  {/if}
</Dialog.Root>

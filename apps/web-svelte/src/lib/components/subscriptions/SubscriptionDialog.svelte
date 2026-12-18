<script lang="ts">
  import type { Snippet } from "svelte";
  import { Dialog } from "bits-ui";
  import type { AccountOption } from "#lib/components/shared/AccountSelect.svelte";
  import type { CategoryOption } from "#lib/components/shared/CategorySelect.svelte";
  import SubscriptionForm from "./SubscriptionForm.svelte";
  import type { SubFormData } from "./types.ts";

  /** Botón (`trigger`) que abre el formulario para crear o editar una suscripción */
  let {
    mode,
    accounts,
    categories,
    currencies,
    subscription,
    trigger,
  }: {
    mode: "create" | "edit";
    accounts: AccountOption[];
    categories: CategoryOption[];
    currencies: string[];
    subscription?: SubFormData;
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
    <SubscriptionForm
      {mode}
      {accounts}
      {categories}
      {currencies}
      {subscription}
      onClose={() => (open = false)}
      onSaved={() => (open = false)}
    />
  {/if}
</Dialog.Root>

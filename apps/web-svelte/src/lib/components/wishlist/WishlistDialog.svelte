<script lang="ts">
  import type { Snippet } from "svelte";
  import { Dialog } from "bits-ui";
  import WishlistForm from "./WishlistForm.svelte";
  import type { WishlistFormData } from "./types.ts";

  /** Botón (`trigger`) que abre el formulario para agregar o editar un producto */
  let {
    mode,
    currencies,
    item,
    trigger,
  }: {
    mode: "create" | "edit";
    currencies: string[];
    item?: WishlistFormData;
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
    <WishlistForm {mode} {currencies} {item} onClose={() => (open = false)} />
  {/if}
</Dialog.Root>

<script lang="ts">
  import type { Snippet } from "svelte";
  import { Dialog } from "bits-ui";
  import CreateUserForm from "./CreateUserForm.svelte";

  let { canInvite, trigger }: { canInvite: boolean; trigger: Snippet<[Record<string, unknown>]> } = $props();
  let open = $state(false);
</script>

<Dialog.Root bind:open>
  <Dialog.Trigger>
    {#snippet child({ props })}
      {@render trigger(props)}
    {/snippet}
  </Dialog.Trigger>
  {#if open}
    <CreateUserForm {canInvite} onClose={() => (open = false)} />
  {/if}
</Dialog.Root>

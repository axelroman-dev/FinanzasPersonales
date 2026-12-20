<script lang="ts">
  import type { Snippet } from "svelte";
  import { Dialog } from "bits-ui";
  import DialogContent from "#lib/components/ui/DialogContent.svelte";

  /** Un ajuste del perfil en su propia ventana: una hoja en el celular */
  let { title, open = $bindable(false), children }: { title: string; open?: boolean; children: Snippet } = $props();
</script>

<Dialog.Root bind:open>
  {#if open}
    <DialogContent sheet>
      <div class="flex flex-col space-y-1.5 text-center sm:text-left">
        <Dialog.Title class="text-lg font-semibold leading-none tracking-tight">{title}</Dialog.Title>
        <Dialog.Description class="sr-only">{title}</Dialog.Description>
      </div>
      <div class="min-w-0 pb-6">{@render children()}</div>
    </DialogContent>
  {/if}
</Dialog.Root>

<script lang="ts">
  import { Dialog } from "bits-ui";
  import { Download, FileText, Loader2, Paperclip } from "@lucide/svelte";
  import { apiFetch } from "@finanzas/client/api/client";
  import type { AttachmentInfo } from "@finanzas/shared/attachment-rules";
  import AttachmentUrl from "#lib/components/shared/AttachmentUrl.svelte";
  import DialogContent from "#lib/components/ui/DialogContent.svelte";

  /** Clip con la cantidad de adjuntos; abre un visor con las fotos y los PDF */
  let { transactionId, description, count }: { transactionId: string; description: string; count: number } =
    $props();

  let open = $state(false);
  let attachments = $state<AttachmentInfo[] | null>(null);

  function setOpen(next: boolean) {
    open = next;
    // Al abrir, cargando de nuevo: se pudieron agregar o borrar recibos
    if (next) attachments = null;
  }

  $effect(() => {
    if (!open) return;
    let ignore = false;
    apiFetch(`/api/transactions/${transactionId}/attachments`)
      .then((res) => (res.ok ? res.json() : []))
      .then((list: AttachmentInfo[]) => {
        if (!ignore) attachments = list;
      });
    return () => {
      ignore = true;
    };
  });
</script>

<Dialog.Root bind:open={() => open, setOpen}>
  <Dialog.Trigger
    class="inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-xs text-muted-foreground hover:text-foreground"
    aria-label={`Ver ${count} recibo(s) de ${description}`}
  >
    <Paperclip class="h-3 w-3" />
    {count}
  </Dialog.Trigger>
  <DialogContent class="max-w-2xl">
    <div class="flex flex-col space-y-1.5 text-center sm:text-left">
      <Dialog.Title class="text-lg font-semibold leading-none tracking-tight">Recibos · {description}</Dialog.Title>
      <Dialog.Description class="sr-only">Los recibos del movimiento</Dialog.Description>
    </div>
    {#if !attachments}
      <div class="flex justify-center p-8"><Loader2 class="h-5 w-5 animate-spin text-muted-foreground" /></div>
    {:else if attachments.length === 0}
      <p class="text-sm text-muted-foreground">Este movimiento no tiene recibos.</p>
    {:else}
      <div class="grid gap-3 sm:grid-cols-2">
        {#each attachments as a (a.id)}
          <AttachmentUrl id={a.id}>
            {#snippet children(url)}
              {#if !url}
                <div class="flex h-32 items-center justify-center rounded-md border">
                  <Loader2 class="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              {:else}
                <div class="rounded-md border overflow-hidden">
                  {#if a.mimeType.startsWith("image/")}
                    <a href={url} target="_blank" rel="noopener">
                      <img src={url} alt={a.originalName} class="w-full max-h-80 object-contain bg-muted/30" />
                    </a>
                  {:else}
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener"
                      class="flex h-32 flex-col items-center justify-center gap-2 bg-muted/30 text-sm hover:text-foreground text-muted-foreground"
                    >
                      <FileText class="h-8 w-8" />
                      Abrir PDF
                    </a>
                  {/if}
                  <div class="flex items-center justify-between gap-2 border-t px-3 py-2 text-xs">
                    <span class="truncate" title={a.originalName}>{a.originalName}</span>
                    <a
                      href={url}
                      download={a.originalName}
                      class="shrink-0 text-muted-foreground hover:text-foreground"
                      aria-label={`Descargar ${a.originalName}`}
                    >
                      <Download class="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              {/if}
            {/snippet}
          </AttachmentUrl>
        {/each}
      </div>
    {/if}
  </DialogContent>
</Dialog.Root>

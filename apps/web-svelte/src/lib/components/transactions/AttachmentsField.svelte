<script lang="ts">
  import { Camera, Paperclip } from "@lucide/svelte";
  import { apiFetch } from "@finanzas/client/api/client";
  import {
    ATTACHMENT_ACCEPT,
    MAX_ATTACHMENT_BYTES,
    MAX_ATTACHMENTS_PER_TRANSACTION,
    type AttachmentInfo,
  } from "@finanzas/shared/attachment-rules";
  import AttachmentUrl from "#lib/components/shared/AttachmentUrl.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import Label from "#lib/components/ui/Label.svelte";
  import { confirm } from "#lib/confirm.svelte.ts";
  import AttachmentThumb from "./AttachmentThumb.svelte";
  import PendingThumb from "./PendingThumb.svelte";

  /**
   * Sección "Recibos" del formulario de movimiento. Los archivos nuevos quedan
   * pendientes y el formulario los sube al guardar (uploadAttachments de
   * @finanzas/client/attachments); los que ya existen se borran en el momento.
   */
  let {
    transactionId,
    pending,
    onPendingChange,
  }: {
    /** Movimiento existente (al editar); al crear todavía no hay id */
    transactionId?: string;
    pending: File[];
    onPendingChange: (files: File[]) => void;
  } = $props();

  let existing = $state<AttachmentInfo[]>([]);
  // svelte-ignore state_referenced_locally
  let loading = $state(!!transactionId);
  let deletingId = $state<string | null>(null);
  let error = $state<string | null>(null);
  let cameraInput = $state<HTMLInputElement | null>(null);
  let fileInput = $state<HTMLInputElement | null>(null);

  // «Tomar foto» solo abre la cámara en celulares y tablets; en la
  // computadora abría el explorador de archivos, igual que «Subir archivo»
  const coarse = window.matchMedia("(pointer: coarse)");
  let canUseCamera = $state(coarse.matches);
  $effect(() => {
    const onChange = () => (canUseCamera = coarse.matches);
    coarse.addEventListener("change", onChange);
    return () => coarse.removeEventListener("change", onChange);
  });

  $effect(() => {
    if (!transactionId) return;
    apiFetch(`/api/transactions/${transactionId}/attachments`)
      .then((res) => (res.ok ? res.json() : []))
      .then((list: AttachmentInfo[]) => (existing = list))
      .finally(() => (loading = false));
  });

  function addFiles(list: FileList | null) {
    error = null;
    if (!list) return;
    const files = Array.from(list);
    const tooBig = files.filter((f) => f.size > MAX_ATTACHMENT_BYTES);
    if (tooBig.length > 0) error = `Pasa de 10 MB: ${tooBig.map((f) => f.name).join(", ")}`;
    const next = [...pending, ...files.filter((f) => f.size <= MAX_ATTACHMENT_BYTES)];
    const room = MAX_ATTACHMENTS_PER_TRANSACTION - existing.length;
    if (next.length > room) error = `Un movimiento admite hasta ${MAX_ATTACHMENTS_PER_TRANSACTION} adjuntos`;
    onPendingChange(next.slice(0, Math.max(room, 0)));
  }

  async function removeExisting(attachment: AttachmentInfo) {
    const ok = await confirm({
      title: "¿Eliminar este recibo?",
      description: `"${attachment.originalName}" se borrará del movimiento.`,
      confirmLabel: "Eliminar",
      destructive: true,
    });
    if (!ok) return;
    deletingId = attachment.id;
    const res = await apiFetch(`/api/attachments/${attachment.id}`, { method: "DELETE" });
    deletingId = null;
    if (res.ok) existing = existing.filter((a) => a.id !== attachment.id);
    else error = "No se pudo eliminar el adjunto";
  }

  const total = $derived(existing.length + pending.length);

  function onPicked(e: Event & { currentTarget: HTMLInputElement }) {
    addFiles(e.currentTarget.files);
    e.currentTarget.value = "";
  }
</script>

<div class="space-y-2">
  <Label class="flex items-center gap-1">
    <Paperclip class="h-3 w-3" />
    Recibos (opcional)
  </Label>

  {#if loading}
    <p class="text-xs text-muted-foreground">Cargando adjuntos…</p>
  {:else if total > 0}
    <div class="flex flex-wrap gap-2">
      {#each existing as a (a.id)}
        <AttachmentUrl id={a.id}>
          {#snippet children(url)}
            <AttachmentThumb
              name={a.originalName}
              src={a.mimeType.startsWith("image/") ? url : null}
              href={url ?? undefined}
              busy={deletingId === a.id}
              onRemove={() => removeExisting(a)}
            />
          {/snippet}
        </AttachmentUrl>
      {/each}
      {#each pending as f, i (`${f.name}-${i}`)}
        <PendingThumb file={f} onRemove={() => onPendingChange(pending.filter((_, j) => j !== i))} />
      {/each}
    </div>
  {/if}

  <div class="flex gap-2">
    {#if canUseCamera}
      <Button
        variant="outline"
        size="sm"
        onclick={() => cameraInput?.click()}
        disabled={total >= MAX_ATTACHMENTS_PER_TRANSACTION}
      >
        <Camera class="h-4 w-4" />
        Tomar foto
      </Button>
    {/if}
    <Button
      variant="outline"
      size="sm"
      onclick={() => fileInput?.click()}
      disabled={total >= MAX_ATTACHMENTS_PER_TRANSACTION}
    >
      <Paperclip class="h-4 w-4" />
      Subir archivo
    </Button>
    <!-- capture abre la cámara del celular -->
    <input bind:this={cameraInput} type="file" accept="image/*" capture="environment" class="hidden" onchange={onPicked} />
    <input bind:this={fileInput} type="file" accept={ATTACHMENT_ACCEPT} multiple class="hidden" onchange={onPicked} />
  </div>
  <p class="text-xs text-muted-foreground">
    Fotos o PDF, hasta 10 MB. Las fotos se guardan sin ubicación ni datos del celular.
  </p>
  {#if error}<p class="text-xs text-destructive">{error}</p>{/if}
</div>

<script lang="ts">
  import AttachmentThumb from "./AttachmentThumb.svelte";

  /** Un archivo elegido que se sube al guardar; las fotos se ven desde memoria */
  let { file, onRemove }: { file: File; onRemove: () => void } = $props();

  let url = $state<string | null>(null);
  $effect(() => {
    if (!file.type.startsWith("image/")) return;
    const objectUrl = URL.createObjectURL(file);
    url = objectUrl;
    return () => URL.revokeObjectURL(objectUrl);
  });
</script>

<AttachmentThumb name={file.name} src={url} pending {onRemove} />

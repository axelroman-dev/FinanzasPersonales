<script lang="ts">
  import type { Snippet } from "svelte";
  import { apiFetch } from "@finanzas/client/api/client";

  /**
   * URL para mostrar o abrir un recibo (como useAttachmentUrl de apps/web).
   * La API pide el token Bearer, que un <img> o un enlace no mandan: se pide
   * con apiFetch y se muestra desde memoria (blob:). `children` recibe la URL,
   * o null mientras carga.
   */
  let { id, children }: { id: string; children: Snippet<[string | null]> } = $props();

  let url = $state<string | null>(null);

  $effect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    apiFetch(`/api/attachments/${id}`)
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!blob || cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        url = objectUrl;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  });
</script>

{@render children(url)}

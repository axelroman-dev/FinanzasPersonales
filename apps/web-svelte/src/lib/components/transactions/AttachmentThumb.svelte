<script lang="ts">
  import { FileText, Loader2, X } from "@lucide/svelte";

  /** Miniatura de un recibo en el formulario, con su botón para quitarlo */
  let {
    name,
    src,
    href,
    pending = false,
    busy = false,
    onRemove,
  }: {
    name: string;
    src: string | null;
    href?: string;
    pending?: boolean;
    busy?: boolean;
    onRemove: () => void;
  } = $props();
</script>

{#snippet content()}
  {#if src}
    <img {src} alt={name} class="h-full w-full object-cover" />
  {:else}
    <FileText class="h-6 w-6 text-muted-foreground" />
  {/if}
{/snippet}

<div
  class="relative h-16 w-16 overflow-hidden rounded-md border bg-muted/30 flex items-center justify-center"
  title={pending ? `${name} (se sube al guardar)` : name}
>
  {#if href}
    <a {href} target="_blank" rel="noopener" class="h-full w-full flex items-center justify-center">
      {@render content()}
    </a>
  {:else}
    {@render content()}
  {/if}
  {#if pending}
    <span class="absolute bottom-0 inset-x-0 bg-background/80 text-[9px] text-center">Nuevo</span>
  {/if}
  <button
    type="button"
    onclick={onRemove}
    disabled={busy}
    class="absolute right-0.5 top-0.5 rounded-full bg-background/90 p-0.5 hover:bg-destructive hover:text-destructive-foreground"
    aria-label={`Quitar ${name}`}
  >
    {#if busy}<Loader2 class="h-3 w-3 animate-spin" />{:else}<X class="h-3 w-3" />{/if}
  </button>
</div>

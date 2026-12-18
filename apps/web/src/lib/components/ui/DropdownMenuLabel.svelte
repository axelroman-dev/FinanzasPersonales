<script lang="ts">
  import type { Snippet } from "svelte";

  /** Título dentro del menú desplegable (como DropdownMenuLabel de apps/web): solo texto */
  let { children }: { children: Snippet } = $props();
</script>

<div class="px-2 py-1.5 text-sm font-semibold">{@render children()}</div>

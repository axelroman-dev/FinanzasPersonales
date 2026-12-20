<script lang="ts">
  import type { Snippet } from "svelte";
  import { goto } from "$app/navigation";
  import { createMe } from "#lib/queries.ts";

  /**
   * Solo deja ver el panel a los admins; a los demás los manda al inicio. Es
   * para la navegación: la seguridad real está en la API (withAdmin).
   */
  let { children }: { children: Snippet } = $props();
  const me = createMe();
  const isAdmin = $derived(me.data?.role === "ADMIN");

  $effect(() => {
    if (me.data && !isAdmin) goto("/", { replace: true });
  });
</script>

{#if isAdmin}{@render children()}{/if}

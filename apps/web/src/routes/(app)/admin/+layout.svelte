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

{#if isAdmin}
  <div class="p-4 sm:p-6 md:p-8 space-y-6 max-w-6xl mx-auto">
    <div class="mb-2">
      <p class="text-xs uppercase tracking-wider text-muted-foreground">Panel de administración</p>
      <h1 class="text-2xl sm:text-3xl font-bold tracking-tight">Administración</h1>
    </div>
    {@render children()}
  </div>
{/if}

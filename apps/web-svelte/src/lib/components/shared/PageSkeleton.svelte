<script lang="ts">
  import { cn } from "@finanzas/client/utils";

  /** Una página que lee de la API, mientras carga. `width`: el ancho de la página, para que no brinque */
  let { width = "max-w-7xl", cards = 3 }: { width?: string; cards?: number } = $props();
</script>

<div class={cn("p-4 sm:p-6 md:p-8 space-y-6 mx-auto", width)} aria-busy="true">
  <div class="h-9 w-40 rounded-md bg-muted animate-pulse"></div>
  <div class="space-y-3">
    {#each { length: cards }, i (i)}
      <div class="h-24 rounded-lg bg-muted animate-pulse"></div>
    {/each}
  </div>
</div>

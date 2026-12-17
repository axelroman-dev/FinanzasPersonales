<script lang="ts">
  import { Construction } from "@lucide/svelte";

  /** Una sección que todavía no se migra desde apps/web (desaparece al terminar la migración) */
  let { title, subtitle }: { title: string; subtitle?: string } = $props();
</script>

<div class="p-4 sm:p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
  <div>
    <h1 class="text-2xl sm:text-3xl font-bold tracking-tight">{title}</h1>
    {#if subtitle}<p class="text-muted-foreground">{subtitle}</p>{/if}
  </div>
  <div class="rounded-lg border border-dashed bg-card text-card-foreground">
    <div class="flex flex-col items-center justify-center p-12 text-center">
      <Construction class="h-12 w-12 text-muted-foreground mb-4" />
      <p class="text-sm text-muted-foreground">Esta sección todavía no está en la interfaz nueva.</p>
    </div>
  </div>
</div>

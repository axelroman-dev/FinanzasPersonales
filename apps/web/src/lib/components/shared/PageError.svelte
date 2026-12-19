<script lang="ts">
  import { cn } from "@finanzas/client/utils";

  /** `what`: qué no se cargó, p. ej. "las cuentas" */
  let { what, error, width = "max-w-7xl" }: { what: string; error: Error; width?: string } = $props();
</script>

<div class={cn("p-4 sm:p-6 md:p-8 mx-auto", width)}>
  <p class="text-sm text-destructive">No se pudieron cargar {what}: {error.message}</p>
</div>

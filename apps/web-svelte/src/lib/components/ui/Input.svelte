<script lang="ts">
  import type { HTMLInputAttributes } from "svelte/elements";
  import { cn } from "@finanzas/client/utils";

  // TODO(migración): las reglas de teclado de los campos numéricos de apps/web
  let { class: className, value = $bindable(), ...rest }: HTMLInputAttributes = $props();
</script>

<input
  bind:value
  class={cn(
    "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
    className
  )}
  {...rest}
/>

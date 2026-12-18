<script lang="ts">
  import type { Snippet } from "svelte";
  import { DropdownMenu } from "bits-ui";
  import { cn } from "@finanzas/client/utils";

  /** Opción del menú desplegable (como DropdownMenuItem de apps/web) */
  let {
    disabled = false,
    onSelect,
    class: className,
    children,
  }: { disabled?: boolean; onSelect?: () => void; class?: string; children: Snippet } = $props();
</script>

<DropdownMenu.Item
  {disabled}
  {onSelect}
  class={cn(
    "relative flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none transition-colors data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
    className
  )}
>
  {@render children()}
</DropdownMenu.Item>

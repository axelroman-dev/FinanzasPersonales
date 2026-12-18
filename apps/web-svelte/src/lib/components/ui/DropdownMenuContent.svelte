<script lang="ts">
  import type { Snippet } from "svelte";
  import { DropdownMenu } from "bits-ui";
  import { cn } from "@finanzas/client/utils";

  /** Contenido del menú desplegable (como DropdownMenuContent de apps/web) */
  let {
    align = "start",
    sideOffset = 4,
    class: className,
    children,
  }: { align?: "start" | "center" | "end"; sideOffset?: number; class?: string; children: Snippet } = $props();
</script>

<DropdownMenu.Portal>
  <DropdownMenu.Content
    {align}
    {sideOffset}
    class={cn(
      "z-50 min-w-[8rem] overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-md outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95",
      className
    )}
  >
    {@render children()}
  </DropdownMenu.Content>
</DropdownMenu.Portal>

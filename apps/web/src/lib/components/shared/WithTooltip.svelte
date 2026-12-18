<script lang="ts">
  import type { Snippet } from "svelte";
  import { Tooltip } from "bits-ui";

  /**
   * Tooltip a la derecha solo con el menú colapsado. `children` recibe los
   * atributos que debe poner en su elemento (los del disparador del tooltip).
   */
  let {
    collapsed,
    label,
    children,
  }: { collapsed: boolean; label: string; children: Snippet<[Record<string, unknown>]> } = $props();
</script>

{#if collapsed}
  <Tooltip.Root>
    <Tooltip.Trigger>
      {#snippet child({ props })}
        {@render children(props)}
      {/snippet}
    </Tooltip.Trigger>
    <Tooltip.Portal>
      <Tooltip.Content
        side="right"
        sideOffset={4}
        class="z-50 overflow-hidden rounded-md border bg-popover px-3 py-1.5 text-sm text-popover-foreground shadow-md animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[side=right]:slide-in-from-left-2"
      >
        {label}
      </Tooltip.Content>
    </Tooltip.Portal>
  </Tooltip.Root>
{:else}
  {@render children({})}
{/if}

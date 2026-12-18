<script lang="ts">
  import { Checkbox } from "bits-ui";
  import { Check } from "@lucide/svelte";
  import { cn } from "@finanzas/client/utils";

  let {
    checked = $bindable(false),
    class: className,
    ...rest
  }: Checkbox.RootProps = $props();
</script>

<Checkbox.Root
  bind:checked
  class={cn(
    "peer h-4 w-4 shrink-0 rounded-sm border border-primary ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground",
    className
  )}
  {...rest}
>
  {#snippet children({ checked })}
    {#if checked}
      <span class="flex items-center justify-center text-current"><Check class="h-4 w-4" /></span>
    {/if}
  {/snippet}
</Checkbox.Root>

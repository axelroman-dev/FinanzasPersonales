<script lang="ts">
  import { Select } from "bits-ui";
  import { Check, ChevronDown, ChevronUp } from "@lucide/svelte";
  import { cn } from "@finanzas/client/utils";

  export type SelectOption = { value: string; label: string };

  /** Selector simple (como el Select de Radix en apps/web) */
  let {
    value = $bindable(""),
    options,
    id,
    disabled = false,
    placeholder = "",
    class: className,
    itemClass,
    "aria-label": ariaLabel,
    onValueChange,
  }: {
    value?: string;
    options: SelectOption[];
    id?: string;
    disabled?: boolean;
    placeholder?: string;
    class?: string;
    /** Clases de cada opción, p. ej. capitalize */
    itemClass?: string;
    "aria-label"?: string;
    onValueChange?: (value: string) => void;
  } = $props();

  const selected = $derived(options.find((o) => o.value === value));
</script>

<Select.Root type="single" bind:value {disabled} items={options} {onValueChange}>
  <Select.Trigger
    {id}
    aria-label={ariaLabel}
    class={cn(
      "flex h-[var(--control)] w-full items-center justify-between rounded-md border border-input bg-card px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1 data-[state=open]:ring-0 data-[state=open]:ring-offset-0",
      className
    )}
  >
    <span class="text-left">{selected?.label ?? placeholder}</span>
    <ChevronDown class="h-4 w-4 opacity-50" />
  </Select.Trigger>
  <Select.Portal>
    <Select.Content
      sideOffset={4}
      class="relative z-[60] max-h-96 min-w-[8rem] w-[var(--bits-select-anchor-width)] overflow-hidden rounded-md border bg-popover text-popover-foreground data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2"
    >
      <!-- Flechas para desplazar la lista cuando no cabe, como en Radix -->
      <Select.ScrollUpButton class="flex cursor-default items-center justify-center py-1">
        <ChevronUp class="h-4 w-4" />
      </Select.ScrollUpButton>
      <Select.Viewport class="p-1">
        {#each options as option (option.value)}
          <Select.Item
            value={option.value}
            label={option.label}
            class={cn(
              "relative flex w-full cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
              itemClass
            )}
          >
            {#snippet children({ selected })}
              <span class="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
                {#if selected}<Check class="h-4 w-4" />{/if}
              </span>
              {option.label}
            {/snippet}
          </Select.Item>
        {/each}
      </Select.Viewport>
      <Select.ScrollDownButton class="flex cursor-default items-center justify-center py-1">
        <ChevronDown class="h-4 w-4" />
      </Select.ScrollDownButton>
    </Select.Content>
  </Select.Portal>
</Select.Root>

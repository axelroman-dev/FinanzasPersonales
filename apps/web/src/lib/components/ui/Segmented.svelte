<script lang="ts">
  import { RadioGroup } from "bits-ui";
  import { cn } from "@finanzas/client/utils";

  /** Opciones en una sola fila, una elegida. `short`: el texto en el celular */
  let {
    value,
    onChange,
    options,
    disabled = false,
    class: className,
    "aria-label": ariaLabel,
  }: {
    value: string;
    onChange: (value: string) => void;
    options: { value: string; label: string; short?: string }[];
    disabled?: boolean;
    class?: string;
    "aria-label": string;
  } = $props();
</script>

<RadioGroup.Root
  bind:value={() => value, onChange}
  {disabled}
  orientation="horizontal"
  aria-label={ariaLabel}
  class={cn("flex rounded-lg bg-secondary p-1", className)}
>
  {#each options as option (option.value)}
    <RadioGroup.Item
      value={option.value}
      aria-label={option.label}
      class="h-9 min-w-0 whitespace-nowrap rounded-md px-3 text-[13px] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 data-[state=checked]:bg-background data-[state=checked]:font-semibold data-[state=checked]:text-foreground lg:h-[30px]"
    >
      {#if option.short}
        <span class="sm:hidden">{option.short}</span><span class="hidden sm:inline">{option.label}</span>
      {:else}
        {option.label}
      {/if}
    </RadioGroup.Item>
  {/each}
</RadioGroup.Root>

<script lang="ts">
  import { Select } from "bits-ui";
  import { Check, ChevronDown, ChevronUp } from "@lucide/svelte";
  import { goto } from "$app/navigation";
  import CategoryIcon from "#lib/components/shared/CategoryIcon.svelte";
  import type { CatNode } from "./types.ts";

  /**
   * Móvil y tablet: selector compacto; la lista completa empujaba el detalle
   * hacia abajo o, junto a la barra lateral, lo dejaba sin espacio
   */
  let { expenses, incomes, selectedId }: { expenses: CatNode[]; incomes: CatNode[]; selectedId: string | null } =
    $props();

  const groups = $derived(
    [
      { label: "Gastos", items: expenses },
      { label: "Ingresos", items: incomes },
    ].filter((g) => g.items.length > 0)
  );
  const selected = $derived([...expenses, ...incomes].find((c) => c.id === selectedId));
  const items = $derived([...expenses, ...incomes].map((c) => ({ value: c.id, label: c.name })));
</script>

<div class="xl:hidden">
  <Select.Root
    type="single"
    value={selectedId ?? ""}
    {items}
    onValueChange={(id) => goto(`/categories/?selected=${id}`)}
  >
    <Select.Trigger
      aria-label="Categoría"
      class="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1 data-[state=open]:ring-0 data-[state=open]:ring-offset-0"
    >
      <span>
        {#if selected}
          <span class="flex items-center gap-2">
            <CategoryIcon icon={selected.icon} color={selected.color} size="sm" />
            {selected.name}
          </span>
        {:else}
          Elige una categoría
        {/if}
      </span>
      <ChevronDown class="h-4 w-4 opacity-50" />
    </Select.Trigger>
    <Select.Portal>
      <Select.Content
        sideOffset={4}
        class="relative z-[60] max-h-96 min-w-[8rem] w-[var(--bits-select-anchor-width)] overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2"
      >
        <Select.ScrollUpButton class="flex cursor-default items-center justify-center py-1">
          <ChevronUp class="h-4 w-4" />
        </Select.ScrollUpButton>
        <Select.Viewport class="p-1">
          {#each groups as group (group.label)}
            <Select.Group>
              <Select.GroupHeading class="px-2 py-1.5 text-xs font-semibold text-muted-foreground">
                {group.label}
              </Select.GroupHeading>
              {#each group.items as cat (cat.id)}
                <Select.Item
                  value={cat.id}
                  label={cat.name}
                  class="relative flex w-full cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground"
                >
                  {#snippet children({ selected: isSelected })}
                    <span class="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
                      {#if isSelected}<Check class="h-4 w-4" />{/if}
                    </span>
                    <span class="flex items-center gap-2">
                      <CategoryIcon icon={cat.icon} color={cat.color} size="sm" />
                      {cat.name}
                    </span>
                  {/snippet}
                </Select.Item>
              {/each}
            </Select.Group>
          {/each}
        </Select.Viewport>
        <Select.ScrollDownButton class="flex cursor-default items-center justify-center py-1">
          <ChevronDown class="h-4 w-4" />
        </Select.ScrollDownButton>
      </Select.Content>
    </Select.Portal>
  </Select.Root>
</div>

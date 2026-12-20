<script lang="ts" module>
  export type CategoryOption = {
    id: string;
    name: string;
    color: string | null;
    icon: string | null;
    kind: "INCOME" | "EXPENSE" | "INTERNAL";
    hidden?: boolean;
    children: { id: string; name: string; icon: string | null; hidden?: boolean }[];
  };
</script>

<script lang="ts">
  import Combobox from "#lib/components/ui/Combobox.svelte";
  import type { ComboboxGroup } from "#lib/components/ui/combobox.ts";
  import CategoryIcon from "./CategoryIcon.svelte";
  import { visibleCategories } from "./visible-categories.ts";

  /**
   * Selector de categoría con búsqueda: cada categoría principal es un título
   * que agrupa (no se puede elegir) y debajo van sus subcategorías con su
   * icono. Se puede filtrar por subcategoría o por principal. El valor elegido
   * se muestra como "Principal › Subcategoría". Solo muestra las del tipo dado, sin las ocultas.
   */
  let {
    categories,
    kind,
    value,
    onChange,
    disabled = false,
  }: {
    categories: CategoryOption[];
    kind: "INCOME" | "EXPENSE";
    /** id de la subcategoría, o "" para ninguna */
    value: string;
    onChange: (id: string) => void;
    disabled?: boolean;
  } = $props();

  const options = $derived(visibleCategories(categories.filter((c) => c.kind === kind), value));

  // Texto del valor elegido: la subcategoría sola no dice de qué principal es.
  // Un movimiento viejo puede estar asignado a la principal: se muestra igual.
  const chosen = $derived.by(() => {
    let found: { label: string; icon: string | null; color: string | null } | undefined;
    for (const cat of categories.filter((c) => c.kind === kind)) {
      if (cat.id === value) found = { label: cat.name, icon: cat.icon, color: cat.color };
      const sub = cat.children.find((c) => c.id === value);
      if (sub) found = { label: `${cat.name} › ${sub.name}`, icon: sub.icon ?? cat.icon, color: cat.color };
    }
    return found;
  });

  const groups = $derived<ComboboxGroup[]>([
    { key: "none", options: [{ value: "", label: "Sin categoría" }] },
    ...options.map((cat) => ({
      key: cat.id,
      heading: true,
      class: "mt-1 border-t pt-1",
      options:
        cat.children.length === 0
          ? [
              {
                value: `${cat.id}:empty`,
                label: "Sin subcategorías",
                keywords: [cat.name],
                disabled: true,
                class: "italic text-xs",
              },
            ]
          : cat.children.map((sub) => ({
              value: sub.id,
              label: sub.name,
              // Buscar por la principal también encuentra sus subcategorías
              keywords: [cat.name],
              class: "pl-10",
            })),
    })),
  ]);

  /** La subcategoría de una opción, con su principal */
  const subs = $derived(
    new Map(options.flatMap((cat) => cat.children.map((sub) => [sub.id, { sub, cat }] as const)))
  );
  const cats = $derived(new Map(options.map((c) => [c.id, c])));
</script>

<Combobox
  {groups}
  {value}
  {onChange}
  {disabled}
  placeholder="Sin categoría"
  searchPlaceholder="Buscar categoría…"
  emptyText="Ninguna categoría coincide"
  selected={chosen ? selectedSnippet : undefined}
>
  {#snippet heading(group)}
    {@const cat = cats.get(group.key)}
    {#if cat}
      <span class="flex items-center gap-2 font-medium text-foreground">
        <CategoryIcon icon={cat.icon} color={cat.color} size="sm" />
        {cat.name}
      </span>
    {/if}
  {/snippet}
  {#snippet optionContent(opt)}
    {@const entry = subs.get(opt.value)}
    {#if entry}
      <span class="flex items-center gap-2">
        <CategoryIcon icon={entry.sub.icon ?? entry.cat.icon} color={entry.cat.color} size="sm" />
        {entry.sub.name}
      </span>
    {:else}
      {opt.label}
    {/if}
  {/snippet}
</Combobox>

{#snippet selectedSnippet()}
  {#if chosen}
    <span class="flex min-w-0 items-center gap-2">
      <CategoryIcon icon={chosen.icon} color={chosen.color} size="sm" />
      <span class="truncate">{chosen.label}</span>
    </span>
  {/if}
{/snippet}

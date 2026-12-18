<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { X } from "@lucide/svelte";
  import { ACCOUNT_TYPE_LABEL, ACCOUNT_TYPE_ORDER, type AccountType } from "@finanzas/shared/account-types";
  import CategoryIcon from "#lib/components/shared/CategoryIcon.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import Combobox from "#lib/components/ui/Combobox.svelte";
  import type { ComboboxGroup } from "#lib/components/ui/combobox.ts";
  import DatePicker from "#lib/components/ui/DatePicker.svelte";
  import Select from "#lib/components/ui/Select.svelte";
  import type { CategoryNode } from "./types.ts";

  type Account = { id: string; name: string; type: AccountType };

  /** Filtros de la lista: viven en la URL (?from=&to=&type=&accountId=&categoryId=) */
  let { accounts, categories }: { accounts: Account[]; categories?: CategoryNode[] } = $props();

  const params = $derived(page.url.searchParams);

  function update(key: string, value: string | null) {
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- local, solo arma la URL
    const next = new URLSearchParams(params.toString());
    if (value && value !== "all" && value !== "none") next.set(key, value);
    else next.delete(key);
    const query = next.toString();
    goto(`/transactions/${query ? `?${query}` : ""}`);
  }

  const hasFilters = $derived(
    ["from", "to", "type", "accountId", "categoryId", "msi"].some((k) => params.get(k))
  );

  const typeOptions = [
    { value: "all", label: "Todos los tipos" },
    { value: "INCOME", label: "Ingreso" },
    { value: "EXPENSE", label: "Gasto" },
    { value: "TRANSFER", label: "Transferencia" },
    { value: "CARD_PAYMENT", label: "Pago de tarjeta" },
  ];

  /** Cuentas agrupadas por tipo, con «Todas» al inicio */
  const accountGroups = $derived<ComboboxGroup[]>([
    { key: "all", options: [{ value: "", label: "Todas las cuentas" }] },
    ...ACCOUNT_TYPE_ORDER.map((type) => ({
      key: type,
      heading: true,
      class: "border-t mt-1 pt-1",
      options: accounts
        .filter((a) => a.type === type)
        .map((a) => ({ value: a.id, label: a.name, keywords: [ACCOUNT_TYPE_LABEL[type]] })),
    })).filter((g) => g.options.length > 0),
  ]);

  /**
   * Categorías agrupadas por principal. Para filtrar, la principal sí se
   * puede elegir: muestra los movimientos de todas sus subcategorías.
   */
  const categoryGroups = $derived<ComboboxGroup[]>([
    { key: "all", options: [{ value: "", label: "Todas las categorías" }] },
    ...(categories ?? []).map((cat) => ({
      key: cat.id,
      class: "border-t mt-1 pt-1",
      options: [
        { value: cat.id, label: cat.name, keywords: cat.children.map((c) => c.name), class: "font-medium" },
        ...cat.children.map((sub) => ({ value: sub.id, label: sub.name, keywords: [cat.name], class: "pl-10" })),
      ],
    })),
  ]);

  /** Cada opción de categoría con su principal (para el ícono y el texto) */
  const categoryEntries = $derived(
    new Map<string, { cat: CategoryNode; sub?: CategoryNode }>(
      (categories ?? []).flatMap((cat) => [
        [cat.id, { cat }] as const,
        ...cat.children.map((sub) => [sub.id, { cat, sub }] as const),
      ])
    )
  );

  /** "Principal › Sub" para la subcategoría elegida; "Principal (todas)" si es ella */
  const selectedCategory = $derived.by(() => {
    const entry = categoryEntries.get(params.get("categoryId") ?? "");
    if (!entry) return undefined;
    return entry.sub ? `${entry.cat.name} › ${entry.sub.name}` : `${entry.cat.name} (todas)`;
  });
</script>

<div class="space-y-3">
  <div class="grid grid-cols-2 gap-2 lg:grid-cols-3 xl:grid-cols-6">
    <DatePicker value={params.get("from") ?? ""} onChange={(v) => update("from", v || null)} placeholder="Desde" clearable />
    <DatePicker value={params.get("to") ?? ""} onChange={(v) => update("to", v || null)} placeholder="Hasta" clearable />
    <Select
      value={params.get("type") ?? "all"}
      onValueChange={(v) => update("type", v === "all" ? null : v)}
      options={typeOptions}
      placeholder="Tipo"
    />
    <Combobox
      groups={accountGroups}
      value={params.get("accountId") ?? ""}
      onChange={(v) => update("accountId", v || null)}
      placeholder="Todas las cuentas"
      searchPlaceholder="Buscar cuenta…"
      emptyText="Ninguna cuenta coincide"
    >
      {#snippet heading(group)}
        <span class="text-[11px] uppercase tracking-wide">{ACCOUNT_TYPE_LABEL[group.key as AccountType]}</span>
      {/snippet}
    </Combobox>
    {#if categories && categories.length > 0}
      <div class="col-span-2 lg:col-span-1">
        <Combobox
          groups={categoryGroups}
          value={params.get("categoryId") ?? ""}
          onChange={(v) => update("categoryId", v || null)}
          placeholder="Todas las categorías"
          searchPlaceholder="Buscar categoría…"
          emptyText="Ninguna categoría coincide"
          selected={selectedCategory ? selectedSnippet : undefined}
        >
          {#snippet optionContent(opt)}
            {@const entry = categoryEntries.get(opt.value)}
            {#if !entry}
              {opt.label}
            {:else if entry.sub}
              <span class="flex items-center gap-2">
                <CategoryIcon icon={entry.sub.icon ?? entry.cat.icon} color={entry.cat.color} size="sm" />
                {entry.sub.name}
              </span>
            {:else}
              <span class="flex items-center gap-2">
                <CategoryIcon icon={entry.cat.icon} color={entry.cat.color} size="sm" />
                {entry.cat.name}
                <span class="text-xs font-normal text-muted-foreground">(todas)</span>
              </span>
            {/if}
          {/snippet}
        </Combobox>
      </div>
    {/if}
    {#if hasFilters}
      <Button variant="outline" onclick={() => goto("/transactions/")} class="col-span-2 lg:col-span-1">
        <X class="h-4 w-4" />
        Limpiar
      </Button>
    {/if}
  </div>
</div>

{#snippet selectedSnippet()}
  {selectedCategory}
{/snippet}

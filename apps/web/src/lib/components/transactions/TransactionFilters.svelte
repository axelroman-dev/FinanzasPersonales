<script lang="ts">
  import { flushSync } from "svelte";
  import { Popover } from "bits-ui";
  import { afterNavigate, goto } from "$app/navigation";
  import { page } from "$app/state";
  import { CalendarDays, Search, X } from "@lucide/svelte";
  import { cn } from "@finanzas/client/utils";
  import { ACCOUNT_TYPE_LABEL, ACCOUNT_TYPE_ORDER, type AccountType } from "@finanzas/shared/account-types";
  import CategoryIcon from "#lib/components/shared/CategoryIcon.svelte";
  import Combobox from "#lib/components/ui/Combobox.svelte";
  import type { ComboboxGroup } from "#lib/components/ui/combobox.ts";
  import DatePicker from "#lib/components/ui/DatePicker.svelte";
  import Segmented from "#lib/components/ui/Segmented.svelte";
  import Select from "#lib/components/ui/Select.svelte";
  import { monthRange, type Period } from "./period.ts";
  import type { CategoryNode } from "./types.ts";

  type Account = { id: string; name: string; type: AccountType };

  /**
   * Filtros de la lista: viven en la URL (?period=&from=&to=&type=&accountId=
   * &categoryId=&q=). En el celular son una fila de chips que se desliza.
   */
  let {
    accounts,
    archivedAccounts,
    categories,
    period,
  }: { accounts: Account[]; archivedAccounts: Account[]; categories?: CategoryNode[]; period: Period } = $props();

  const params = $derived(page.url.searchParams);

  function update(changes: Record<string, string | null>, options: { replace?: boolean; keepFocus?: boolean } = {}) {
    // Se parte de la URL de este momento: la búsqueda llega con retraso
    const next = new URL(page.url.href);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.searchParams.set(key, value);
      else next.searchParams.delete(key);
    }
    return goto(`${next.pathname}${next.search}`, options);
  }

  // Periodo
  let periodOpen = $state(false);
  const now = new Date();
  const presets = [
    { label: "Este mes", changes: { from: null, to: null, period: null } },
    { label: "Mes pasado", changes: { ...monthRange(now.getFullYear(), now.getMonth() - 1), period: null } },
    { label: "Este año", changes: { from: `${now.getFullYear()}-01-01`, to: `${now.getFullYear()}-12-31`, period: null } },
    { label: "Todo", changes: { from: null, to: null, period: "all" } },
  ];

  function setDate(key: "from" | "to", value: string) {
    const range = { from: period.from ?? null, to: period.to ?? null, [key]: value || null };
    // Sin ninguna fecha es «todo», no el mes en curso
    update({ ...range, period: range.from || range.to ? null : "all" });
  }

  // Tipo
  const typeOptions = [
    { value: "all", label: "Todos" },
    { value: "EXPENSE", label: "Gastos" },
    { value: "INCOME", label: "Ingresos" },
    { value: "TRANSFER", label: "Transferencias" },
    { value: "CARD_PAYMENT", label: "Pagos de tarjeta" },
  ];
  const setType = (value: string) => update({ type: value === "all" ? null : value });

  // Búsqueda: lo escrito pasa a la URL al dejar de teclear
  let typed = $state<string | null>(null);
  let searchOpen = $state(false);
  let searchInput = $state<HTMLInputElement | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const search = $derived(typed ?? params.get("q") ?? "");
  const showSearch = $derived(searchOpen || search !== "");

  function onSearch(value: string) {
    typed = value;
    clearTimeout(timer);
    timer = setTimeout(() => update({ q: value.trim() || null }, { replace: true, keepFocus: true }), 300);
  }

  function clearSearch() {
    clearTimeout(timer);
    typed = null;
    searchOpen = false;
    update({ q: null }, { replace: true });
  }

  // Atrás y adelante: manda la URL
  afterNavigate(({ type }) => {
    if (type === "popstate") typed = null;
  });
  $effect(() => () => clearTimeout(timer));

  const hasFilters = $derived(["type", "accountId", "categoryId", "msi", "q"].some((k) => params.get(k)));

  function clearAll() {
    clearTimeout(timer);
    typed = null;
    searchOpen = false;
    update({ type: null, accountId: null, categoryId: null, msi: null, q: null });
  }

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
    })),
    {
      key: "archived",
      heading: true,
      class: "border-t mt-1 pt-1",
      options: archivedAccounts.map((a) => ({ value: a.id, label: a.name, keywords: ["Archivadas"] })),
    },
  ].filter((g) => g.options.length > 0));
  const selectedAccount = $derived([...accounts, ...archivedAccounts].find((a) => a.id === params.get("accountId"))?.name);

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
  const selectedCategory = $derived.by(() => {
    const entry = categoryEntries.get(params.get("categoryId") ?? "");
    return entry?.sub?.name ?? entry?.cat.name;
  });

  /** Chip en el celular, botón en escritorio; con el acento si filtra algo */
  const chip = (active: boolean) =>
    cn(
      "h-9 w-auto shrink-0 gap-1.5 rounded-full px-3.5 text-muted-foreground lg:rounded-md lg:px-3",
      active && "border-primary bg-primary-soft font-medium text-primary"
    );
</script>

<div role="search" class="space-y-3 lg:flex lg:flex-wrap lg:items-center lg:gap-2 lg:space-y-0">
  <div class="-mx-5 flex gap-2 overflow-x-auto px-5 py-1 [scrollbar-width:none] lg:mx-0 lg:contents">
    <button
      type="button"
      aria-label="Buscar"
      aria-expanded={showSearch}
      onclick={() => {
        // Enfocar dentro del mismo toque: si no, iOS no abre el teclado
        flushSync(() => (searchOpen = true));
        searchInput?.focus();
      }}
      class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-muted-foreground lg:hidden"
    >
      <Search class="h-4 w-4" />
    </button>

    <Popover.Root bind:open={periodOpen}>
      <Popover.Trigger
        aria-label="Periodo: {period.label}"
        class={cn(
          "flex items-center whitespace-nowrap border text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:bg-card",
          chip(true),
          "lg:border-input lg:bg-card lg:font-normal lg:text-foreground"
        )}
      >
        <CalendarDays class="h-4 w-4" />
        {period.label}
      </Popover.Trigger>
      <div class="contents">
        <Popover.Content
          strategy="fixed"
          align="start"
          sideOffset={4}
          trapFocus={false}
          class="z-[60] w-72 rounded-lg border bg-popover p-3 text-popover-foreground outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0"
        >
          <div class="grid grid-cols-2 gap-2">
            {#each presets as preset (preset.label)}
              <button
                type="button"
                class="h-10 rounded-md border text-sm hover:bg-accent"
                onclick={() => {
                  periodOpen = false;
                  update(preset.changes);
                }}
              >
                {preset.label}
              </button>
            {/each}
          </div>
          <p class="mb-1.5 mt-4 text-xs text-subtle">O elige las fechas</p>
          <div class="space-y-2">
            <DatePicker value={period.from ?? ""} onChange={(v) => setDate("from", v)} placeholder="Desde" clearable />
            <DatePicker value={period.to ?? ""} onChange={(v) => setDate("to", v)} placeholder="Hasta" clearable />
          </div>
        </Popover.Content>
      </div>
    </Popover.Root>

    <Segmented
      value={params.get("type") ?? "all"}
      onChange={setType}
      options={typeOptions.map((o) => (o.value === "CARD_PAYMENT" ? { ...o, label: "Pagos" } : o))}
      aria-label="Tipo"
      class="hidden p-[3px] lg:flex [&>*]:px-2.5"
    />
    <Select
      bind:value={() => params.get("type") ?? "", setType}
      options={typeOptions}
      placeholder="Tipo"
      aria-label="Tipo"
      class="{chip(!!params.get('type'))} whitespace-nowrap lg:hidden"
    />

    <Combobox
      groups={accountGroups}
      value={params.get("accountId") ?? ""}
      onChange={(v) => update({ accountId: v || null })}
      searchPlaceholder="Buscar cuenta…"
      emptyText="Ninguna cuenta coincide"
      aria-label="Cuenta: {selectedAccount ?? 'todas'}"
      class="{chip(!!selectedAccount)} max-w-52"
    >
      {#snippet selected()}{selectedAccount ?? "Cuenta"}{/snippet}
      {#snippet heading(group)}
        <span class="text-[11px] uppercase tracking-wide">{ACCOUNT_TYPE_LABEL[group.key as AccountType] ?? "Archivadas"}</span>
      {/snippet}
    </Combobox>

    {#if categories && categories.length > 0}
      <Combobox
        groups={categoryGroups}
        value={params.get("categoryId") ?? ""}
        onChange={(v) => update({ categoryId: v || null })}
        searchPlaceholder="Buscar categoría…"
        emptyText="Ninguna categoría coincide"
        aria-label="Categoría: {selectedCategory ?? 'todas'}"
        class="{chip(!!selectedCategory)} max-w-52"
      >
        {#snippet selected()}{selectedCategory ?? "Categoría"}{/snippet}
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
    {/if}

    {#if hasFilters}
      <button
        type="button"
        onclick={clearAll}
        aria-label="Limpiar filtros"
        title="Limpiar filtros"
        class="flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm text-muted-foreground hover:text-foreground lg:rounded-md lg:px-2"
      >
        <X class="h-4 w-4" />
        <span class="lg:hidden">Limpiar</span>
      </button>
    {/if}
  </div>

  <div
    class={cn(
      "relative items-center lg:flex lg:min-w-[140px] lg:flex-1",
      showSearch ? "flex" : "hidden"
    )}
  >
    <Search class="pointer-events-none absolute left-3 h-4 w-4 text-subtle" />
    <input
      bind:this={searchInput}
      type="text"
      enterkeyhint="search"
      aria-label="Buscar por descripción"
      placeholder="Buscar"
      value={search}
      oninput={(e) => onSearch(e.currentTarget.value)}
      onblur={() => (searchOpen = false)}
      class="h-11 w-full rounded-md border border-input bg-card pl-9 pr-10 text-sm placeholder:text-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:h-9"
    />
    {#if search}
      <button
        type="button"
        onclick={clearSearch}
        aria-label="Borrar la búsqueda"
        class="absolute right-1 flex h-9 w-9 items-center justify-center text-muted-foreground hover:text-foreground"
      >
        <X class="h-4 w-4" />
      </button>
    {/if}
  </div>
</div>

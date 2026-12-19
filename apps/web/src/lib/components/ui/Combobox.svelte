<script lang="ts">
  import type { Snippet } from "svelte";
  import { Command, Popover } from "bits-ui";
  import { Check, ChevronDown, Search } from "@lucide/svelte";
  import { cn } from "@finanzas/client/utils";
  import { comboboxFilter, type ComboboxGroup, type ComboboxOption } from "./combobox";

  /**
   * Selector con búsqueda (como el Combobox de apps/web): se abre como un
   * select, pero se puede escribir para filtrar las opciones (sin importar
   * acentos) y elegir con flechas y Enter. Si se escribe con el selector
   * enfocado, se abre ya buscando ese texto.
   */
  let {
    groups,
    value,
    onChange,
    placeholder = "Selecciona…",
    searchPlaceholder = "Buscar…",
    emptyText = "Sin resultados",
    selected,
    heading,
    optionContent,
    optionAside,
    disabled = false,
    class: className,
    "aria-label": ariaLabel,
  }: {
    groups: ComboboxGroup[];
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    searchPlaceholder?: string;
    emptyText?: string;
    /** Cómo mostrar el valor elegido en el botón; por defecto su etiqueta */
    selected?: Snippet;
    /** El título de un grupo con `heading: true` */
    heading?: Snippet<[ComboboxGroup]>;
    /** Cómo pintar una opción; por defecto su etiqueta */
    optionContent?: Snippet<[ComboboxOption]>;
    /** Contenido a la derecha de una opción, p. ej. el saldo */
    optionAside?: Snippet<[ComboboxOption]>;
    disabled?: boolean;
    class?: string;
    "aria-label"?: string;
  } = $props();

  let open = $state(false);
  let search = $state("");
  let input = $state<HTMLInputElement | null>(null);
  const listId = $props.id();

  const selectedOption = $derived(groups.flatMap((g) => g.options).find((o) => o.value === value));

  function setOpen(next: boolean) {
    open = next;
    // Cada vez que se abre, la búsqueda empieza vacía
    if (!next) search = "";
  }

  function choose(next: string) {
    onChange(next);
    setOpen(false);
  }

  // Escribir sobre el botón cerrado abre la búsqueda con esa letra
  function onTriggerKeyDown(e: KeyboardEvent) {
    if (open || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.length === 1 && e.key !== " ") {
      e.preventDefault();
      search = e.key;
      open = true;
    }
  }
</script>

<Popover.Root bind:open={() => open, setOpen}>
  <Popover.Trigger {disabled}>
    {#snippet child({ props })}
      <button
        {...props}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        onkeydown={onTriggerKeyDown}
        class={cn(
          "flex h-[var(--control)] w-full items-center justify-between gap-2 rounded-md border border-input bg-card px-3 py-2 text-left text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
      >
        <span class={cn("min-w-0 flex-1 truncate", !selected && !selectedOption && "text-muted-foreground")}>
          {#if selected}
            {@render selected()}
          {:else}
            {selectedOption?.label ?? placeholder}
          {/if}
        </span>
        <ChevronDown class="h-4 w-4 shrink-0 opacity-50" />
      </button>
    {/snippet}
  </Popover.Trigger>
  <!-- Sin portal: dentro de un diálogo la lista se monta en él, así el foco
       no sale del modal y se puede escribir en la búsqueda -->
  <!-- En un div sin caja: el space-y del padre no le pone margen al contenedor
       flotante (lo bajaría 8 px) -->
  <div class="contents">
    <Popover.Content
      strategy="fixed"
      id={listId}
      align="start"
      sideOffset={4}
      trapFocus={false}
      onOpenAutoFocus={(e) => {
        e.preventDefault();
        input?.focus();
      }}
      class="z-[60] w-[var(--bits-popover-anchor-width)] min-w-[14rem] rounded-md border bg-popover p-0 text-popover-foreground outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2"
    >
      <Command.Root filter={comboboxFilter} loop shouldFilter>
        <div class="flex items-center gap-2 border-b px-3">
          <Search class="h-4 w-4 shrink-0 opacity-50" />
          <Command.Input
            bind:ref={input}
            bind:value={search}
            placeholder={searchPlaceholder}
            class="h-[var(--control)] w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>
        <Command.List class="max-h-72 overflow-y-auto overscroll-contain p-1">
          <Command.Viewport>
            <Command.Empty class="py-6 text-center text-sm text-muted-foreground">{emptyText}</Command.Empty>
            {#each groups as group (group.key)}
              <Command.Group class={group.class}>
                {#if group.heading && heading}
                  <Command.GroupHeading class="px-2 py-1.5 text-xs text-muted-foreground">
                    {@render heading(group)}
                  </Command.GroupHeading>
                {/if}
                <Command.GroupItems>
                  {#each group.options as opt (opt.value || "__none__")}
                    <Command.Item
                      value={opt.value || "__none__"}
                      keywords={[opt.label, ...(opt.keywords ?? [])]}
                      disabled={opt.disabled}
                      onSelect={() => choose(opt.value)}
                      class={cn(
                        "relative flex cursor-default select-none items-center gap-2 rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none data-[selected]:bg-accent data-[selected]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
                        opt.class
                      )}
                    >
                      {#if opt.value === value && !opt.disabled}
                        <Check class="absolute left-2 h-4 w-4" />
                      {/if}
                      <span class="min-w-0 flex-1 truncate">
                        {#if optionContent}{@render optionContent(opt)}{:else}{opt.label}{/if}
                      </span>
                      {#if optionAside}<span class="ml-auto shrink-0 pl-4">{@render optionAside(opt)}</span>{/if}
                    </Command.Item>
                  {/each}
                </Command.GroupItems>
              </Command.Group>
            {/each}
          </Command.Viewport>
        </Command.List>
      </Command.Root>
    </Popover.Content>
  </div>
</Popover.Root>

<script lang="ts">
  import { Popover } from "bits-ui";
  import { History } from "@lucide/svelte";
  import { suggestDescriptions } from "@finanzas/client/description-suggestions";
  import { cn } from "@finanzas/client/utils";
  import Input from "#lib/components/ui/Input.svelte";

  /**
   * Campo de descripción con sugerencias de las que ya se usaron: al escribir
   * aparecen las que coinciden (sin importar acentos) y se eligen con el mouse
   * o con flechas y Enter. Si no se elige ninguna, se guarda lo escrito.
   */
  let {
    value,
    onChange,
    known,
    id,
    placeholder,
    required = false,
    disabled = false,
  }: {
    value: string;
    onChange: (value: string) => void;
    /** Descripciones ya usadas, de la más usada a la menos */
    known: string[];
    id?: string;
    placeholder?: string;
    required?: boolean;
    disabled?: boolean;
  } = $props();

  let open = $state(false);
  let active = $state(-1);
  let anchor = $state<HTMLDivElement | null>(null);
  const listId = $props.id();

  const suggestions = $derived(suggestDescriptions(known, value));
  const show = $derived(open && suggestions.length > 0);

  function choose(text: string) {
    onChange(text);
    open = false;
    active = -1;
  }

  function onkeydown(e: KeyboardEvent) {
    if (!show) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = active + (e.key === "ArrowDown" ? 1 : -1);
      // -1 = ninguna marcada (Enter guarda lo escrito)
      active = next < -1 ? suggestions.length - 1 : next >= suggestions.length ? -1 : next;
    } else if (e.key === "Enter" && active >= 0 && active < suggestions.length) {
      // Elegir la sugerencia, no enviar el formulario
      e.preventDefault();
      choose(suggestions[active]);
    } else if (e.key === "Escape") {
      open = false;
    }
  }
</script>

<div bind:this={anchor}>
  <Input
    {id}
    {placeholder}
    {required}
    {disabled}
    {value}
    autocomplete="off"
    role="combobox"
    aria-expanded={show}
    aria-controls={listId}
    aria-autocomplete="list"
    oninput={(e) => {
      onChange(e.currentTarget.value);
      open = true;
      active = -1;
    }}
    onfocus={() => (open = true)}
    onblur={() => (open = false)}
    {onkeydown}
  />
</div>

<Popover.Root open={show}>
  <!-- Sin portal (dentro del diálogo) y sin tomar el foco: se sigue escribiendo -->
  <!-- En un div sin caja: el space-y del padre no le pone margen al contenedor
       flotante (lo bajaría 8 px) -->
  <div class="contents">
    <Popover.Content
      strategy="fixed"
      customAnchor={anchor}
      align="start"
      sideOffset={4}
      trapFocus={false}
      onOpenAutoFocus={(e) => e.preventDefault()}
      onCloseAutoFocus={(e) => e.preventDefault()}
      interactOutsideBehavior="ignore"
      escapeKeydownBehavior="ignore"
      class="z-[60] w-[var(--bits-popover-anchor-width)] rounded-md border bg-popover p-1 text-popover-foreground shadow-md outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2"
    >
      <ul id={listId} role="listbox" aria-label="Descripciones usadas">
        {#each suggestions as text, i (text)}
          <li
            role="option"
            aria-selected={i === active}
            onmousedown={(e) => {
              // mousedown: elegir antes de que el campo pierda el foco
              e.preventDefault();
              choose(text);
            }}
            onmouseenter={() => (active = i)}
            class={cn(
              "flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm",
              i === active && "bg-accent text-accent-foreground"
            )}
          >
            <History class="h-3.5 w-3.5 shrink-0 opacity-50" />
            <span class="truncate">{text}</span>
          </li>
        {/each}
      </ul>
    </Popover.Content>
  </div>
</Popover.Root>

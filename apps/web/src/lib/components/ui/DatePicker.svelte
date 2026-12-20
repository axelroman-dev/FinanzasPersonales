<script lang="ts">
  import { Popover } from "bits-ui";
  import { CalendarDays, X } from "@lucide/svelte";
  import { cn } from "@finanzas/client/utils";
  import { formatDayInput, parseDayInput } from "#lib/date-input.ts";
  import { formatDay, parseDay } from "#lib/dates.ts";
  import { touch } from "#lib/media.svelte.ts";
  import Calendar from "./Calendar.svelte";

  /**
   * Selector de fecha. El valor es "YYYY-MM-DD" (o "" sin fecha), como el de
   * un <input type="date">.
   * - Con mouse y teclado se escribe («20/12», «ayer», «3 dic») o se elige en
   *   el calendario; ↑ y ↓ mueven un día.
   * - En pantallas táctiles abre el selector del sistema, más cómodo al dedo.
   */
  let {
    value,
    onChange,
    placeholder,
    clearable = false,
    class: className,
    id,
  }: {
    value: string;
    onChange: (value: string) => void;
    /** Qué fecha es («Desde»); el formato se agrega solo */
    placeholder?: string;
    /** Deja quitar la fecha */
    clearable?: boolean;
    class?: string;
    id?: string;
  } = $props();

  let open = $state(false);
  const selected = $derived(parseDay(value));
  const dayLabel = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric" });

  // Lo escrito; se vuelve a la fecha guardada cuando esta cambia
  let text = $state("");
  let invalid = $state(false);
  $effect(() => {
    text = selected ? formatDayInput(selected) : "";
    invalid = false;
  });

  function pick(day: Date | null) {
    const next = day ? formatDay(day) : "";
    // Sin cambios no avisa: en los filtros cada aviso es una navegación
    if (next !== value) onChange(next);
    text = day ? formatDayInput(day) : "";
    invalid = false;
  }

  /** Lee lo escrito: si no se entiende, lo deja marcado y no cambia la fecha */
  function commit() {
    if (text === (selected ? formatDayInput(selected) : "")) return;
    if (text.trim() === "") {
      if (clearable) pick(null);
      else text = selected ? formatDayInput(selected) : "";
      return;
    }
    const day = parseDayInput(text);
    if (day) pick(day);
    else invalid = true;
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      commit();
    } else if (e.key === "Escape" && (invalid || text !== (selected ? formatDayInput(selected) : ""))) {
      // Primero deshace lo escrito; otro Escape ya cierra lo que lo contiene
      e.stopPropagation();
      text = selected ? formatDayInput(selected) : "";
      invalid = false;
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      const base = parseDayInput(text) ?? selected ?? new Date();
      pick(new Date(base.getFullYear(), base.getMonth(), base.getDate() + (e.key === "ArrowUp" ? 1 : -1)));
    }
  }

  const field =
    "h-[var(--control)] w-full rounded-md border border-input bg-card text-sm ring-offset-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2";
</script>

{#if touch.value}
  <!-- La etiqueta se ve; encima, transparente, el campo del sistema que recibe el toque -->
  <div class={cn("relative", className)}>
    <div class={cn(field, "flex items-center gap-2 px-3", clearable && selected && "pr-10")} aria-hidden="true">
      <CalendarDays class="h-4 w-4 shrink-0 opacity-50" />
      <span class={cn("flex-1 truncate", !selected && "text-muted-foreground")}>
        {selected ? dayLabel.format(selected) : (placeholder ?? "Elegir fecha")}
      </span>
    </div>
    <input
      {id}
      type="date"
      {value}
      aria-label={placeholder ?? "Fecha"}
      onchange={(e) => (e.currentTarget.value || clearable) && onChange(e.currentTarget.value)}
      class="absolute inset-0 h-full w-full cursor-pointer opacity-0"
    />
    {#if clearable && selected}
      <button
        type="button"
        onclick={() => onChange("")}
        aria-label="Quitar fecha"
        class="absolute inset-y-0 right-0 z-10 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
      >
        <X class="h-4 w-4" />
      </button>
    {/if}
  </div>
{:else}
  <Popover.Root bind:open>
    <div class={cn("relative", className)}>
      <input
        {id}
        bind:value={text}
        onblur={commit}
        {onkeydown}
        oninput={() => (invalid = false)}
        placeholder={placeholder ? `${placeholder} · dd/mm/aaaa` : "dd/mm/aaaa"}
        autocomplete="off"
        spellcheck={false}
        aria-invalid={invalid}
        title={invalid ? "No reconozco esa fecha. Escríbela como 20/12/2026, «20 dic» o «ayer»" : undefined}
        class={cn(
          field,
          "px-3 tabular-nums placeholder:text-subtle focus-visible:outline-none",
          clearable && selected ? "pr-[4.5rem]" : "pr-10",
          invalid && "border-destructive focus-within:ring-destructive"
        )}
      />
      {#if clearable && selected}
        <button
          type="button"
          onclick={() => pick(null)}
          aria-label="Quitar fecha"
          class="absolute inset-y-0 right-9 flex w-8 items-center justify-center text-muted-foreground hover:text-foreground"
        >
          <X class="h-3.5 w-3.5" />
        </button>
      {/if}
      <Popover.Trigger
        aria-label="Abrir calendario"
        class="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <CalendarDays class="h-4 w-4" />
      </Popover.Trigger>
    </div>
    <!-- Sin portal: dentro de un diálogo el calendario se monta en él -->
    <!-- En un div sin caja: el space-y del padre no le pone margen al contenedor
         flotante (lo bajaría 8 px) -->
    <div class="contents">
      <Popover.Content
        strategy="fixed"
        align="start"
        sideOffset={4}
        trapFocus={false}
        class="z-[60] w-auto rounded-md border bg-popover p-0 text-popover-foreground outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2"
      >
        <Calendar
          {selected}
          onSelect={(d) => {
            pick(d);
            open = false;
          }}
        />
        <div class="flex justify-between border-t px-3 py-2">
          <button
            type="button"
            class="text-sm text-primary hover:underline"
            onclick={() => {
              pick(new Date());
              open = false;
            }}
          >
            Hoy
          </button>
          {#if clearable && selected}
            <button
              type="button"
              class="text-sm text-muted-foreground hover:text-foreground"
              onclick={() => {
                pick(null);
                open = false;
              }}
            >
              Quitar
            </button>
          {/if}
        </div>
      </Popover.Content>
    </div>
  </Popover.Root>
{/if}

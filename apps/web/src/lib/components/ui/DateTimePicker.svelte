<script lang="ts">
  import { Popover } from "bits-ui";
  import { CalendarDays } from "@lucide/svelte";
  import { cn } from "@finanzas/client/utils";
  import { formatDateTimeInput, parseDateTimeInput } from "#lib/date-input.ts";
  import { formatDateTime, parseDateTime } from "#lib/dates.ts";
  import { touch } from "#lib/media.svelte.ts";
  import Calendar from "./Calendar.svelte";
  import TimeColumn from "./TimeColumn.svelte";

  /**
   * Selector de fecha y hora. El valor es "YYYY-MM-DDTHH:mm" en hora local,
   * como el de un <input type="datetime-local">.
   * - Con mouse y teclado se escribe («ayer 14:30», «20/12 9am», solo «16:45»)
   *   o se elige en el calendario con las columnas de hora y minutos, que
   *   quedan en borrador hasta «Aceptar». ↑ y ↓ mueven un día.
   * - En pantallas táctiles abre el selector del sistema.
   */
  let { value, onChange, id }: { value: string; onChange: (value: string) => void; id?: string } = $props();

  let open = $state(false);
  const current = $derived(parseDateTime(value));
  // svelte-ignore state_referenced_locally
  let draft = $state(parseDateTime(value));

  let text = $state("");
  let invalid = $state(false);
  $effect(() => {
    text = formatDateTimeInput(current);
    invalid = false;
  });

  const HOURS = Array.from({ length: 24 }, (_, i) => i);
  const MINUTES = Array.from({ length: 60 }, (_, i) => i);
  const label = new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  function save(d: Date) {
    const next = formatDateTime(d);
    if (next !== value) onChange(next);
    text = formatDateTimeInput(d);
    invalid = false;
  }

  function commit() {
    if (text === formatDateTimeInput(current)) return;
    const d = parseDateTimeInput(text, current);
    if (d) save(d);
    else invalid = true;
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      commit();
    } else if (e.key === "Escape" && (invalid || text !== formatDateTimeInput(current))) {
      e.stopPropagation();
      text = formatDateTimeInput(current);
      invalid = false;
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      const base = parseDateTimeInput(text, current) ?? current;
      const delta = e.key === "ArrowUp" ? 1 : -1;
      save(new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta, base.getHours(), base.getMinutes()));
    }
  }

  function set(patch: { day?: Date; hours?: number; minutes?: number }) {
    const d = patch.day ?? draft;
    draft = new Date(
      d.getFullYear(),
      d.getMonth(),
      d.getDate(),
      patch.hours ?? draft.getHours(),
      patch.minutes ?? draft.getMinutes()
    );
  }

  function setOpen(next: boolean) {
    if (next) draft = parseDateTimeInput(text, current) ?? current;
    open = next;
  }

  const field =
    "h-[var(--control)] w-full rounded-md border border-input bg-card text-sm ring-offset-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2";
</script>

{#if touch.value}
  <!-- La etiqueta se ve; encima, transparente, el campo del sistema que recibe el toque -->
  <div class="relative">
    <div class={cn(field, "flex items-center gap-2 px-3")} aria-hidden="true">
      <CalendarDays class="h-4 w-4 shrink-0 opacity-50" />
      <span class="flex-1 truncate tabular-nums">{label.format(current)}</span>
    </div>
    <input
      {id}
      type="datetime-local"
      {value}
      onchange={(e) => e.currentTarget.value && onChange(e.currentTarget.value)}
      class="absolute inset-0 h-full w-full cursor-pointer opacity-0"
    />
  </div>
{:else}
  <Popover.Root bind:open={() => open, setOpen}>
    <div class="relative">
      <input
        {id}
        bind:value={text}
        onblur={commit}
        {onkeydown}
        oninput={() => (invalid = false)}
        placeholder="dd/mm/aaaa hh:mm"
        autocomplete="off"
        spellcheck={false}
        aria-invalid={invalid}
        title={invalid ? "No reconozco esa fecha. Escríbela como 20/12/2026 14:30, «ayer 9am» o solo la hora" : undefined}
        class={cn(
          field,
          "px-3 pr-10 tabular-nums placeholder:text-subtle focus-visible:outline-none",
          invalid && "border-destructive focus-within:ring-destructive"
        )}
      />
      <Popover.Trigger
        aria-label="Abrir calendario"
        class="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <CalendarDays class="h-4 w-4" />
      </Popover.Trigger>
    </div>
    <!-- Sin portal: dentro de un diálogo se monta en él -->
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
        <div class="flex flex-col sm:flex-row">
          <Calendar selected={draft} onSelect={(day) => set({ day })} />
          <!-- Las columnas toman la altura del calendario (en móvil, una fija) -->
          <div class="relative h-44 border-t sm:h-auto sm:w-32 sm:border-l sm:border-t-0">
            <div class="absolute inset-0 flex">
              <TimeColumn label="Hora" options={HOURS} value={draft.getHours()} onChange={(hours) => set({ hours })} />
              <TimeColumn
                label="Minutos"
                options={MINUTES}
                value={draft.getMinutes()}
                onChange={(minutes) => set({ minutes })}
                class="border-l"
              />
            </div>
          </div>
        </div>
        <div class="flex items-center justify-between gap-3 border-t px-3 py-2">
          <button type="button" class="text-sm text-primary hover:underline" onclick={() => (draft = new Date())}>
            Ahora
          </button>
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground"
              onclick={() => (open = false)}
            >
              Cancelar
            </button>
            <button
              type="button"
              class="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground hover:bg-primary/90"
              onclick={() => {
                save(draft);
                open = false;
              }}
            >
              Aceptar
            </button>
          </div>
        </div>
      </Popover.Content>
    </div>
  </Popover.Root>
{/if}

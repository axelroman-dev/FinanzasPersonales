<script lang="ts">
  import { Popover } from "bits-ui";
  import { CalendarDays } from "@lucide/svelte";
  import { formatDateTime, parseDateTime } from "#lib/dates.ts";
  import Calendar from "./Calendar.svelte";
  import TimeColumn from "./TimeColumn.svelte";

  /**
   * Selector de fecha y hora: calendario y, al lado, columnas de horas (24 h)
   * y minutos. Los cambios quedan en borrador hasta «Aceptar»; cerrar o
   * «Cancelar» los descarta. El valor es "YYYY-MM-DDTHH:mm" en hora local,
   * como el de un <input type="datetime-local">.
   */
  let { value, onChange, id }: { value: string; onChange: (value: string) => void; id?: string } = $props();

  let open = $state(false);
  const current = $derived(parseDateTime(value));
  // svelte-ignore state_referenced_locally
  let draft = $state(parseDateTime(value));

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
    if (next) draft = current;
    open = next;
  }
</script>

<Popover.Root bind:open={() => open, setOpen}>
  <Popover.Trigger
    {id}
    class="flex h-10 w-full items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-left text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
  >
    <CalendarDays class="h-4 w-4 shrink-0 opacity-50" />
    <span class="flex-1 truncate tabular-nums">{label.format(current)}</span>
  </Popover.Trigger>
  <!-- Sin portal: dentro de un diálogo se monta en él -->
  <!-- En un div sin caja: el space-y del padre no le pone margen al contenedor
       flotante (lo bajaría 8 px) -->
  <div class="contents">
    <Popover.Content
      strategy="fixed"
      align="start"
      sideOffset={4}
      trapFocus={false}
      class="z-[60] w-auto rounded-md border bg-popover p-0 text-popover-foreground shadow-md outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2"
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
              onChange(formatDateTime(draft));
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

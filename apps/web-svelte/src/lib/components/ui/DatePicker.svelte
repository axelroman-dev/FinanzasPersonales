<script lang="ts">
  import { Popover } from "bits-ui";
  import { CalendarDays, X } from "@lucide/svelte";
  import { cn } from "@finanzas/client/utils";
  import { formatDay, parseDay } from "#lib/dates.ts";
  import Calendar from "./Calendar.svelte";

  /**
   * Selector de fecha con calendario. El valor es "YYYY-MM-DD" (o "" sin
   * fecha), como el de un <input type="date">.
   */
  let {
    value,
    onChange,
    placeholder = "Elegir fecha",
    clearable = false,
    class: className,
    id,
  }: {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    /** Muestra una × para quitar la fecha */
    clearable?: boolean;
    class?: string;
    id?: string;
  } = $props();

  let open = $state(false);
  const selected = $derived(parseDay(value));
  const dayLabel = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric" });
</script>

<Popover.Root bind:open>
  <div class={cn("relative", className)}>
    <Popover.Trigger
      {id}
      class="flex h-10 w-full items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-left text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <CalendarDays class="h-4 w-4 shrink-0 opacity-50" />
      <span class={cn("flex-1 truncate", !selected && "text-muted-foreground")}>
        {selected ? dayLabel.format(selected) : placeholder}
      </span>
    </Popover.Trigger>
    {#if clearable && selected}
      <button
        type="button"
        onclick={() => onChange("")}
        aria-label="Quitar fecha"
        class="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
      >
        <X class="h-3.5 w-3.5" />
      </button>
    {/if}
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
      class="z-[60] w-auto rounded-md border bg-popover p-0 text-popover-foreground shadow-md outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2"
    >
      <Calendar
        {selected}
        onSelect={(d) => {
          onChange(formatDay(d));
          open = false;
        }}
      />
      <div class="flex justify-between border-t px-3 py-2">
        <button
          type="button"
          class="text-sm text-primary hover:underline"
          onclick={() => {
            onChange(formatDay(new Date()));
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
              onChange("");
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

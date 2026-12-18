<script lang="ts">
  import { ChevronLeft, ChevronRight } from "@lucide/svelte";
  import { cn } from "@finanzas/client/utils";
  import { sameDay } from "#lib/dates.ts";

  /**
   * Calendario mensual en español, con el mismo aspecto que el de apps/web
   * (react-day-picker): la semana empieza en lunes y se ven los días de los
   * meses vecinos.
   */
  let {
    selected,
    onSelect,
    class: className,
  }: { selected: Date | undefined; onSelect: (day: Date) => void; class?: string } = $props();

  // svelte-ignore state_referenced_locally
  const start = selected ?? new Date();
  let month = $state(new Date(start.getFullYear(), start.getMonth(), 1));

  const WEEKDAYS = ["lu", "ma", "mi", "ju", "vi", "sá", "do"];
  // «diciembre 2026», como react-day-picker (Intl agrega «de» entre mes y año)
  const monthName = new Intl.DateTimeFormat("es-MX", { month: "long" });
  const caption = (d: Date) => `${monthName.format(d)} ${d.getFullYear()}`;
  const dayLabel = new Intl.DateTimeFormat("es-MX", { dateStyle: "full" });

  /** Las semanas del mes, de lunes a domingo */
  const weeks = $derived.by(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    // Lunes = 0
    const offset = (first.getDay() + 6) % 7;
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- local, se recorre y se descarta
    const cursor = new Date(first.getFullYear(), first.getMonth(), 1 - offset);
    const rows: Date[][] = [];
    do {
      const row: Date[] = [];
      for (let i = 0; i < 7; i++) {
        row.push(new Date(cursor));
        cursor.setDate(cursor.getDate() + 1);
      }
      rows.push(row);
    } while (cursor.getMonth() === month.getMonth());
    return rows;
  });

  const today = new Date();
  const move = (delta: number) => (month = new Date(month.getFullYear(), month.getMonth() + delta, 1));
</script>

<div class={cn("p-3", className)}>
  <div class="relative flex flex-col">
    <div class="absolute inset-x-0 top-0 flex h-8 items-center justify-between">
      <button
        type="button"
        aria-label="Ir al mes anterior"
        onclick={() => move(-1)}
        class="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
      >
        <ChevronLeft class="h-4 w-4" />
      </button>
      <button
        type="button"
        aria-label="Ir al mes siguiente"
        onclick={() => move(1)}
        class="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
      >
        <ChevronRight class="h-4 w-4" />
      </button>
    </div>
    <div class="space-y-3">
      <div class="flex h-8 items-center justify-center">
        <span class="text-sm font-medium capitalize" aria-live="polite">{caption(month)}</span>
      </div>
      <table class="w-full border-collapse" role="grid">
        <thead>
          <tr class="flex">
            {#each WEEKDAYS as wd (wd)}
              <th class="w-9 text-[0.75rem] font-normal capitalize text-muted-foreground">{wd}</th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each weeks as week (week[0].getTime())}
            <tr class="mt-1 flex w-full">
              {#each week as day (day.getTime())}
                {@const isSelected = !!selected && sameDay(day, selected)}
                {@const outside = day.getMonth() !== month.getMonth()}
                <td
                  class={cn(
                    "h-9 w-9 p-0 text-center text-sm",
                    outside && "text-muted-foreground/50",
                    sameDay(day, today) && "[&>button]:font-semibold [&>button]:text-primary",
                    // Al final: si el día elegido es hoy, gana su color
                    isSelected && "[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary"
                  )}
                >
                  <button
                    type="button"
                    aria-label={dayLabel.format(day)}
                    aria-pressed={isSelected}
                    onclick={() => onSelect(day)}
                    class="inline-flex h-9 w-9 items-center justify-center rounded-md tabular-nums transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {day.getDate()}
                  </button>
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </div>
</div>

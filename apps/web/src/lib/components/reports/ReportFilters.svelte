<script lang="ts">
  import { Popover } from "bits-ui";
  import { ChevronDown } from "@lucide/svelte";
  import { goto } from "$app/navigation";
  import { cn } from "@finanzas/client/utils";
  import { readPeriod } from "#lib/components/transactions/period.ts";
  import DatePicker from "#lib/components/ui/DatePicker.svelte";
  import { activePreset, monthsRange, PRESETS } from "./range.ts";

  /** Periodo del reporte: atajos o fechas; vive en la URL (?from=&to=) */
  let { from, to }: { from: string; to: string } = $props();

  const activeMonths = $derived(activePreset(from, to));

  function setRange(range: { from: string; to: string }) {
    // Este mes es el de por defecto: no va en la URL
    const query = activePreset(range.from, range.to) === 1 ? "" : `?${new URLSearchParams(range)}`;
    goto(`/reports/${query}`, { reset: false });
  }

  const chip = (active: boolean) =>
    cn(
      "flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      active && "border-primary bg-primary-soft font-medium text-primary hover:text-primary"
    );
</script>

<div
  role="group"
  aria-label="Periodo"
  class="relative -mx-5 flex gap-2 overflow-x-auto px-5 py-1 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0"
>
  {#each PRESETS as preset (preset.months)}
    <button
      type="button"
      aria-pressed={activeMonths === preset.months}
      onclick={() => setRange(monthsRange(preset.months))}
      class={chip(activeMonths === preset.months)}
    >
      {preset.label}
    </button>
  {/each}
  <Popover.Root>
    <Popover.Trigger class={chip(activeMonths === null)}>
      <span class="sr-only">Fechas:</span>
      {readPeriod({ from, to }, false).label}
      <ChevronDown class="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
    </Popover.Trigger>
    <div class="contents">
      <Popover.Content
        strategy="fixed"
        align="end"
        sideOffset={4}
        trapFocus={false}
        class="z-[60] w-72 space-y-3 rounded-lg border bg-popover p-3 text-popover-foreground outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0"
      >
        <!-- Si una fecha se pasa de la otra, la arrastra -->
        <div class="space-y-1.5">
          <label for="report-from" class="text-xs text-subtle">Desde</label>
          <DatePicker id="report-from" value={from} onChange={(v) => setRange({ from: v, to: v > to ? v : to })} />
        </div>
        <div class="space-y-1.5">
          <label for="report-to" class="text-xs text-subtle">Hasta</label>
          <DatePicker id="report-to" value={to} onChange={(v) => setRange({ from: v < from ? v : from, to: v })} />
        </div>
      </Popover.Content>
    </div>
  </Popover.Root>
</div>

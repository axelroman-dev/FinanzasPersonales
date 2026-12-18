<script lang="ts">
  import { Calendar } from "@lucide/svelte";
  import { goto } from "$app/navigation";
  import { cn } from "@finanzas/client/utils";
  import Button from "#lib/components/ui/Button.svelte";
  import DatePicker from "#lib/components/ui/DatePicker.svelte";
  import { activePreset, monthsRange, PRESETS } from "./range.ts";

  /** Fechas del reporte y atajos de rango; el rango vive en la URL (?from=&to=) */
  let {
    from,
    to,
    defaultFrom,
    defaultTo,
  }: { from: string; to: string; defaultFrom: string; defaultTo: string } = $props();

  const activeMonths = $derived(activePreset(from, to));

  function pushRange(newFrom: string, newTo: string) {
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- local, solo arma la URL
    const next = new URLSearchParams();
    if (newFrom && newFrom !== defaultFrom) next.set("from", newFrom);
    if (newTo && newTo !== defaultTo) next.set("to", newTo);
    const query = next.toString();
    goto(`/reports/${query ? `?${query}` : ""}`, { reset: false });
  }
</script>

<div class="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
  <!-- Móvil: fechas en dos columnas con la etiqueta arriba -->
  <div class="grid grid-cols-2 gap-2 lg:flex lg:items-center">
    <label class="flex flex-col gap-1 lg:flex-row lg:items-center lg:gap-2">
      <span class="flex items-center gap-2 text-sm text-muted-foreground">
        <Calendar class="hidden h-4 w-4 lg:block" />
        Desde
      </span>
      <DatePicker class="lg:w-44" value={from} onChange={(v) => pushRange(v, to)} />
    </label>
    <label class="flex flex-col gap-1 lg:flex-row lg:items-center lg:gap-2">
      <span class="text-sm text-muted-foreground">Hasta</span>
      <DatePicker class="lg:w-44" value={to} onChange={(v) => pushRange(from, v)} />
    </label>
  </div>
  <div class="grid grid-cols-4 gap-1 lg:ml-auto lg:flex">
    {#each PRESETS as preset (preset.months)}
      <Button
        size="sm"
        onclick={() => {
          const r = monthsRange(preset.months);
          pushRange(r.from, r.to);
        }}
        class={cn(
          // Por defecto lucen neutros (sin relleno)
          "bg-transparent px-2 text-muted-foreground border border-border lg:px-3",
          // En hover se muestran destacados
          "hover:bg-secondary hover:text-foreground hover:border-border",
          // El seleccionado se ve siempre destacado
          activeMonths === preset.months &&
            "bg-primary text-primary-foreground border-primary hover:bg-primary/90 hover:text-primary-foreground"
        )}
      >
        {preset.label}
      </Button>
    {/each}
  </div>
</div>

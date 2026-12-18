<script lang="ts">
  import { formatCurrency } from "@finanzas/client/utils";
  import { pieAngles, polarToCartesian, sectorPath } from "./pie.ts";

  type Slice = { id: string; name: string; color: string | null; total: number };

  /**
   * Gráfica de dona con la parte de cada categoría en el total (como
   * CategoryPieChart de apps/web, que usa recharts). Cada rebanada usa el color
   * de su categoría; el desglose completo va debajo, en la lista.
   */
  let { items, total, currency }: { items: Slice[]; total: number; currency: string } = $props();

  /** Más rebanadas ya no se distinguen: el resto se junta en «Otras» */
  const MAX_SLICES = 6;
  const FALLBACK_COLOR = "#71717a";
  /** Margen de recharts alrededor del área de la gráfica */
  const MARGIN = 5;
  const listFormat = new Intl.ListFormat("es", { type: "conjunction" });

  const slices = $derived<Slice[]>(
    items.length <= MAX_SLICES
      ? items
      : [
          ...items.slice(0, MAX_SLICES - 1),
          {
            id: "__others__",
            name: "Otras",
            color: FALLBACK_COLOR,
            total: items.slice(MAX_SLICES - 1).reduce((s, i) => s + i.total, 0),
          },
        ]
  );
  const grouped = $derived(items.length > MAX_SLICES ? items.slice(MAX_SLICES - 1) : []);

  let width = $state(0);
  let height = $state(0);
  const cx = $derived(width / 2);
  const cy = $derived(height / 2);
  const outer = $derived(Math.max(0, Math.min(width - 2 * MARGIN, height - 2 * MARGIN) / 2));
  const inner = $derived(outer * 0.62);
  const angles = $derived(pieAngles(slices.map((s) => s.total), 90, -270));

  // Tooltip: como recharts, junto al centro de la rebanada, no del cursor
  let active = $state<number | null>(null);
  let tooltip = $state<HTMLDivElement | null>(null);
  let tooltipSize = $state({ width: 0, height: 0 });
  $effect(() => {
    if (active === null || !tooltip) return;
    tooltipSize = { width: tooltip.offsetWidth, height: tooltip.offsetHeight };
  });
  const anchor = $derived(
    active === null ? { x: 0, y: 0 } : polarToCartesian(cx, cy, (inner + outer) / 2, angles[active].midAngle)
  );
  function place(coord: number, size: number, length: number): number {
    const negative = coord - size - 10;
    const positive = coord + 10;
    if (positive + size > MARGIN + length - 2 * MARGIN) return Math.max(negative, MARGIN);
    return Math.max(positive, MARGIN);
  }
  const tooltipX = $derived(place(anchor.x, tooltipSize.width, width));
  const tooltipY = $derived(place(anchor.y, tooltipSize.height, height));
</script>

<div class="space-y-2">
  <div class="relative mx-auto h-56 w-full max-w-xs">
    <div class="recharts-responsive-container" style:width="100%" style:height="100%" style:min-width="0">
      <div
        class="recharts-wrapper"
        style:position="relative"
        style:cursor="default"
        style:width="100%"
        style:height="100%"
        bind:clientWidth={width}
        bind:clientHeight={height}
      >
        {#if width > 0 && height > 0}
          <svg class="recharts-surface" {width} {height} viewBox="0 0 {width} {height}">
            <g class="recharts-pie">
              {#each slices as s, i (s.id)}
                <!-- svelte-ignore a11y_no_static_element_interactions -->
                <path
                  d={sectorPath(cx, cy, inner, outer, angles[i].startAngle, angles[i].endAngle)}
                  fill={s.color ?? FALLBACK_COLOR}
                  stroke="hsl(var(--card))"
                  stroke-width="2"
                  onmouseenter={() => (active = i)}
                  onmouseleave={() => (active = null)}
                />
              {/each}
            </g>
          </svg>

          <div
            class="recharts-tooltip-wrapper"
            style:pointer-events="none"
            style:visibility={active === null ? "hidden" : "visible"}
            style:position="absolute"
            style:top="0"
            style:left="0"
            style:transform="translate({tooltipX}px, {tooltipY}px)"
          >
            {#if active !== null}
              {@const s = slices[active]}
              <div bind:this={tooltip} class="rounded-md border bg-popover px-3 py-2 text-sm shadow-md">
                <p class="flex items-center gap-2 font-medium">
                  <span class="h-2.5 w-2.5 rounded-full" style:background-color={s.color ?? FALLBACK_COLOR}></span>
                  {s.name}
                </p>
                <p class="tabular-nums text-muted-foreground">
                  {formatCurrency(s.total, currency)} · {((s.total / total) * 100).toFixed(1)}%
                </p>
              </div>
            {/if}
          </div>
        {/if}
      </div>
    </div>
    <!-- Total en el centro de la dona -->
    <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
      <span class="text-xs text-muted-foreground">Total</span>
      <span class="text-lg font-bold tabular-nums">{formatCurrency(total, currency)}</span>
    </div>
  </div>
  {#if grouped.length > 0}
    <p class="text-center text-xs text-muted-foreground">
      Otras: {listFormat.format(grouped.map((g) => g.name))}
    </p>
  {/if}
</div>

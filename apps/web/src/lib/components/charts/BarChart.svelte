<script lang="ts" generics="T extends Record<string, unknown>">
  import { preserveEndTicks, textSize } from "./axis-ticks.ts";
  import { niceTicks } from "./nice-ticks.ts";

  /**
   * Gráfica de barras agrupadas en SVG, con el mismo aspecto que el BarChart
   * de recharts en apps/web (márgenes, ejes, cuadrícula punteada, leyenda
   * abajo y tooltip al pasar el mouse). Solo lo que usa la app: eje X de
   * categorías, eje Y numérico desde 0.
   */
  let {
    data,
    xKey,
    series,
    height = 260,
    formatValue = (n: number) => String(n),
  }: {
    data: T[];
    xKey: keyof T & string;
    series: { key: keyof T & string; name: string; color: string }[];
    height?: number;
    formatValue?: (n: number) => string;
  } = $props();

  // Como recharts: margen de 5, eje Y de 60 px, eje X de 30 px
  const MARGIN = 5;
  const Y_AXIS = 60;
  const X_AXIS = 30;
  const TICK = 6 + 2; // tickSize + tickMargin
  const BAR_GAP = 4;
  const AXIS_COLOR = "rgb(var(--muted-foreground))";

  let width = $state(0);
  let legendHeight = $state(0);

  const plot = $derived({
    x: MARGIN + Y_AXIS,
    y: MARGIN,
    width: Math.max(width - 2 * MARGIN - Y_AXIS, 0),
    height: Math.max(height - 2 * MARGIN - X_AXIS - legendHeight, 0),
  });

  const yTicks = $derived.by(() => {
    const max = Math.max(0, ...data.flatMap((d) => series.map((s) => Number(d[s.key]) || 0)));
    return niceTicks(0, max);
  });
  const yMin = $derived(yTicks[0]);
  const yMax = $derived(yTicks[yTicks.length - 1]);
  const yScale = (v: number) => plot.y + plot.height - ((v - yMin) / (yMax - yMin || 1)) * plot.height;

  const band = $derived(data.length ? plot.width / data.length : 0);
  const xCenter = (i: number) => plot.x + band * i + band / 2;

  /** Ancho de una barra y su desplazamiento en la categoría (getBarPosition de recharts) */
  const bars = $derived.by(() => {
    const offset = band * 0.1;
    const gap = band - 2 * offset - (series.length - 1) * BAR_GAP <= 0 ? 0 : BAR_GAP;
    let size = (band - 2 * offset - (series.length - 1) * gap) / series.length;
    if (size > 1) size = Math.trunc(size);
    return series.map((_, i) => ({ offset: offset + (size + gap) * i, size }));
  });

  // Las marcas que caben, con los límites del lienzo completo (como recharts)
  const xTicks = $derived(
    preserveEndTicks(
      data.map((d, i) => ({ value: i, coordinate: xCenter(i) })),
      (t) => textSize(String(data[t.value][xKey])).width,
      { start: 0, end: width }
    )
  );
  const yAxisTicks = $derived(
    preserveEndTicks(
      yTicks.map((v) => ({ value: v, coordinate: yScale(v) })),
      (t) => textSize(String(t.value)).height,
      { start: 0, end: height }
    )
  );

  /** Líneas de la cuadrícula: las marcas más los bordes del área */
  const gridX = $derived([...xTicks.map((t) => t.coordinate), plot.x, plot.x + plot.width]);
  const gridY = $derived.by(() => {
    const ys = yAxisTicks.map((t) => t.coordinate);
    const top = plot.y;
    const bottom = plot.y + plot.height;
    return [...ys, ...(ys.includes(top) ? [] : [top]), ...(ys.includes(bottom) ? [] : [bottom])];
  });

  /** Barra con las esquinas de arriba redondeadas (radio 4, como en apps/web) */
  function barPath(x: number, y: number, w: number, h: number): string | null {
    if (w === 0 || h === 0) return null;
    const r = Math.min(4, Math.abs(w) / 2, Math.abs(h));
    if (r <= 0) return `M${x},${y}h${w}v${h}h${-w}Z`;
    return (
      `M${x},${y + r}A${r},${r},0,0,1,${x + r},${y}L${x + w - r},${y}` +
      `A${r},${r},0,0,1,${x + w},${y + r}L${x + w},${y + h}L${x},${y + h}Z`
    );
  }

  // Tooltip
  let active = $state<number | null>(null);
  let mouseY = $state(0);
  let tooltip = $state<HTMLDivElement | null>(null);
  let tooltipSize = $state({ width: 0, height: 0 });

  function onmousemove(e: MouseEvent) {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const inside = x >= plot.x && x <= plot.x + plot.width && y >= plot.y && y <= plot.y + plot.height;
    active = inside && band > 0 ? Math.min(Math.floor((x - plot.x) / band), data.length - 1) : null;
    mouseY = y;
  }

  $effect(() => {
    if (active === null || !tooltip) return;
    tooltipSize = { width: tooltip.offsetWidth, height: tooltip.offsetHeight };
  });

  /** Como recharts: 10 px a la derecha y abajo del cursor, sin salirse del área */
  function place(coord: number, size: number, start: number, length: number): number {
    const negative = coord - size - 10;
    const positive = coord + 10;
    if (positive + size > start + length) return Math.max(negative, start);
    return Math.max(positive, start);
  }
  const tooltipX = $derived(active === null ? 0 : place(xCenter(active), tooltipSize.width, plot.x, plot.width));
  const tooltipY = $derived(place(mouseY, tooltipSize.height, plot.y, plot.height));
</script>

<div class="recharts-responsive-container" style:width="100%" style:height="{height}px" style:min-width="0">
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="recharts-wrapper"
    style:position="relative"
    style:cursor="default"
    style:width="100%"
    style:height="{height}px"
    bind:clientWidth={width}
    {onmousemove}
    onmouseleave={() => (active = null)}
  >
    {#if width > 0}
      <svg class="recharts-surface" {width} {height} viewBox="0 0 {width} {height}">
        <g class="recharts-cartesian-grid">
          {#each gridY as y, i (i)}
            <line x1={plot.x} y1={y} x2={plot.x + plot.width} y2={y} stroke="rgb(var(--border))" fill="none" stroke-dasharray="3 3" />
          {/each}
          {#each gridX as x, i (i)}
            <line x1={x} y1={plot.y} x2={x} y2={plot.y + plot.height} stroke="rgb(var(--border))" fill="none" stroke-dasharray="3 3" />
          {/each}
        </g>
        <g class="recharts-xAxis">
          {#each xTicks as t (t.value)}
            <text x={t.tickCoord} y={plot.y + plot.height + TICK} fill={AXIS_COLOR} stroke="none" font-size="12" text-anchor="middle">
              <tspan x={t.tickCoord} dy="0.71em">{data[t.value][xKey]}</tspan>
            </text>
          {/each}
        </g>
        <g class="recharts-yAxis">
          {#each yAxisTicks as t (t.value)}
            <text x={plot.x - TICK} y={t.tickCoord} fill={AXIS_COLOR} stroke="none" font-size="12" text-anchor="end">
              <tspan x={plot.x - TICK} dy="0.355em">{t.value}</tspan>
            </text>
          {/each}
        </g>
        {#if active !== null}
          <rect
            class="recharts-tooltip-cursor"
            x={plot.x + band * active}
            y={plot.y}
            width={band}
            height={plot.height}
            fill="rgb(var(--accent))"
            opacity="0.3"
          />
        {/if}
        {#each series as s, si (s.key)}
          <g class="recharts-bar">
            {#each data as d, i (i)}
              {@const v = Number(d[s.key]) || 0}
              {@const top = yScale(v)}
              {@const path = barPath(plot.x + band * i + bars[si].offset, top, bars[si].size, yScale(0) - top)}
              {#if path}<path d={path} fill={s.color} />{/if}
            {/each}
          </g>
        {/each}
      </svg>

      <div
        class="recharts-legend-wrapper"
        style:position="absolute"
        style:width="{width - 2 * MARGIN}px"
        style:height="auto"
        style:left="{MARGIN}px"
        style:bottom="{MARGIN}px"
        style:font-size="12px"
        bind:clientHeight={legendHeight}
      >
        <ul style:padding="0" style:margin="0" style:text-align="center">
          {#each series as s (s.key)}
            <li style:display="inline-block" style:margin-right="10px">
              <svg width="14" height="14" viewBox="0 0 32 32" style:display="inline-block" style:vertical-align="middle" style:margin-right="4px">
                <path stroke="none" fill={s.color} d="M0,4h32v24h-32z" />
              </svg>
              <span style:color={s.color}>{s.name}</span>
            </li>
          {/each}
        </ul>
      </div>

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
          <div
            bind:this={tooltip}
            style:margin="0"
            style:padding="10px"
            style:background-color="rgb(var(--popover))"
            style:border="1px solid rgb(var(--border))"
            style:border-radius="6px"
            style:font-size="12px"
            style:white-space="nowrap"
          >
            <p style:margin="0">{data[active][xKey]}</p>
            <ul style:padding="0" style:margin="0">
              {#each series as s (s.key)}
                <li style:display="block" style:padding-top="4px" style:padding-bottom="4px" style:color={s.color}>
                  <span>{s.name}</span><span>{" : "}</span><span>{formatValue(Number(data[active][s.key]) || 0)}</span>
                </li>
              {/each}
            </ul>
          </div>
        {/if}
      </div>
    {/if}
  </div>
</div>

<script lang="ts">
  import type { DashboardDTO } from "@finanzas/api/lib/queries/dashboard";
  import { formatMoney } from "#lib/money.ts";
  import { dayAndMonth, spreadLabels } from "./dashboard.ts";

  /**
   * Ingresos y gastos acumulados del mes, hasta hoy. Cada línea lleva su
   * nombre y su total al final; al pasar el mouse (o tocar) se ve cada día.
   */
  let {
    flow,
    period,
    currency,
  }: { flow: DashboardDTO["flow"]; period: DashboardDTO["period"]; currency: string } = $props();

  const TOP = 28; // «Hoy»
  const BOTTOM = 26; // Fechas
  const LABEL_GAP = 12;

  let width = $state(0);
  let active = $state<number | null>(null);

  const height = $derived(width < 480 ? 190 : 236);
  const base = $derived(height - BOTTOM);
  const days = $derived(flow.slice(0, period.day));
  const last = $derived(days[days.length - 1]);
  const money = (n: number) => formatMoney(n, currency);
  const date = (day: number) => dayAndMonth(new Date(period.year, period.month - 1, day));

  // Ancho aproximado del total, en semibold de 13 px
  const labelWidth = $derived(Math.max(8, money(last.incomeCum).length, money(last.expenseCum).length) * 8);
  // A fin de mes el eje se encoge para que las etiquetas quepan a la derecha de hoy
  const plotWidth = $derived(
    period.day > 1
      ? Math.max(Math.min(width, ((width - LABEL_GAP - labelWidth) * (flow.length - 1)) / (period.day - 1)), 0)
      : width
  );
  const x = (day: number) => ((day - 1) / (flow.length - 1)) * plotWidth;
  const max = $derived(Math.max(last.incomeCum, last.expenseCum, 1));
  const y = (value: number) => base - (value / max) * (base - TOP - 10);

  // Los ingresos llegan de golpe (escalones); los gastos, poco a poco
  const incomePath = $derived(
    `M0,${base}V${y(days[0].incomeCum)}` + days.slice(1).map((d) => `H${x(d.day)}V${y(d.incomeCum)}`).join("")
  );
  const expensePath = $derived("M" + days.map((d) => `${x(d.day)},${y(d.expenseCum)}`).join("L"));

  const labelY = $derived(spreadLabels(y(last.incomeCum), y(last.expenseCum), 36, TOP + 14, base - 18));
  const shown = $derived(active === null ? null : days[active - 1]);

  function onpointer(e: PointerEvent) {
    const left = (e.currentTarget as HTMLElement).getBoundingClientRect().left;
    const day = Math.round(((e.clientX - left) / (plotWidth || 1)) * (flow.length - 1)) + 1;
    active = Math.min(Math.max(day, 1), days.length);
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="relative touch-pan-y"
  style:height="{height}px"
  bind:clientWidth={width}
  onpointermove={onpointer}
  onpointerdown={onpointer}
  onpointerleave={() => (active = null)}
>
  {#if width > 0}
    <svg
      {width}
      {height}
      class="block overflow-visible"
      role="img"
      aria-label="Al {date(period.day)}: ingresos {money(last.incomeCum)}, gastos {money(last.expenseCum)}"
    >
      <line x1="0" x2={plotWidth} y1={base} y2={base} class="stroke-border" />
      <line x1={x(period.day)} x2={x(period.day)} y1={TOP - 4} y2={base} class="stroke-subtle" stroke-dasharray="2 4" />
      <text x={Math.max(x(period.day), 12)} y={TOP - 12} text-anchor="middle" class="fill-subtle text-[11px]">Hoy</text>
      <text x="0" y={height - 6} class="fill-subtle text-[11px]">{date(1)}</text>
      <text x={plotWidth} y={height - 6} text-anchor="end" class="fill-subtle text-[11px]">{date(flow.length)}</text>

      <path d={incomePath} fill="none" class="stroke-success" stroke-width="2" stroke-linejoin="round" />
      <path d={expensePath} fill="none" class="stroke-destructive" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />

      {#if shown}
        <line x1={x(shown.day)} x2={x(shown.day)} y1={TOP} y2={base} class="stroke-muted-foreground" />
      {/if}
      {#each [shown ?? last] as d (d.day)}
        <circle cx={x(d.day)} cy={y(d.incomeCum)} r="5" class="fill-success stroke-background" stroke-width="2" />
        <circle cx={x(d.day)} cy={y(d.expenseCum)} r="5" class="fill-destructive stroke-background" stroke-width="2" />
      {/each}

      <!-- Con un día elegido, sus datos van en el recuadro -->
      {#each shown ? [] : [{ name: "↑ Ingresos", total: last.incomeCum, at: labelY[0] }, { name: "↓ Gastos", total: last.expenseCum, at: labelY[1] }] as label (label.name)}
        <text x={x(period.day) + LABEL_GAP} y={label.at - 2} class="fill-muted-foreground text-xs">{label.name}</text>
        <text x={x(period.day) + LABEL_GAP} y={label.at + 14} class="fill-foreground text-[13px] font-semibold">{money(label.total)}</text>
      {/each}
    </svg>

    {#if shown}
      {@const onLeft = x(shown.day) > width / 2}
      <div
        aria-hidden="true"
        class="pointer-events-none absolute top-6 z-10 rounded-md border bg-popover p-3 text-xs tabular-nums"
        style:left={onLeft ? undefined : `${x(shown.day) + 12}px`}
        style:right={onLeft ? `${width - x(shown.day) + 12}px` : undefined}
      >
        <p class="mb-1.5 font-semibold">{date(shown.day)}</p>
        <div class="grid grid-cols-[auto_auto_auto] gap-x-3 gap-y-1 text-right">
          <span></span><span class="text-subtle">Del día</span><span class="text-subtle">Acumulado</span>
          <span class="text-left text-muted-foreground"><span class="text-success">↑</span> Ingresos</span>
          <span>{money(shown.income)}</span><span class="font-semibold">{money(shown.incomeCum)}</span>
          <span class="text-left text-muted-foreground"><span class="text-destructive">↓</span> Gastos</span>
          <span>{money(shown.expense)}</span><span class="font-semibold">{money(shown.expenseCum)}</span>
        </div>
      </div>
    {/if}
  {/if}
</div>

<!-- Lo mismo en tabla, para lectores de pantalla: los días con movimientos -->
<div class="sr-only">
  <table>
    <caption>Ingresos y gastos por día</caption>
    <thead><tr><th>Día</th><th>Ingresos</th><th>Gastos</th></tr></thead>
    <tbody>
      {#each days.filter((d) => d.income || d.expense) as d (d.day)}
        <tr><td>{date(d.day)}</td><td>{money(d.income)}</td><td>{money(d.expense)}</td></tr>
      {/each}
    </tbody>
  </table>
</div>

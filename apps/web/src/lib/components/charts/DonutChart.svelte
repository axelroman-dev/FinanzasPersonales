<script lang="ts">
  import { formatMoney, moneyParts } from "#lib/money.ts";
  import { pieAngles, sectorPath } from "./pie.ts";

  type Slice = { id: string; name: string; color: string; total: number };

  /**
   * La parte de cada categoría en el total. Al centro va el total, o la parte
   * señalada; los nombres y montos completos están en la tabla de al lado.
   */
  let { slices, label, note, currency }: { slices: Slice[]; label: string; note: string; currency: string } = $props();

  const total = $derived(slices.reduce((s, i) => s + i.total, 0));
  const angles = $derived(pieAngles(slices.map((s) => s.total), 90, -270));
  const percent = (s: Slice) => `${total > 0 ? ((s.total / total) * 100).toFixed(1) : "0.0"}%`;

  let activeId = $state<string | null>(null);
  const active = $derived(slices.find((s) => s.id === activeId));
</script>

<div class="relative mx-auto aspect-square w-full max-w-[208px]">
  <svg
    viewBox="0 0 200 200"
    role="img"
    aria-label="{label}: {slices.map((s) => `${s.name} ${percent(s)}`).join(', ')}"
    class="h-full w-full"
    onpointerleave={() => (activeId = null)}
  >
    {#each slices as s, i (s.id)}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <path
        d={sectorPath(100, 100, 72, 99, angles[i].startAngle, angles[i].endAngle)}
        fill={s.color}
        stroke="rgb(var(--background))"
        stroke-width="2"
        opacity={active && active.id !== s.id ? 0.35 : 1}
        class="transition-opacity motion-reduce:transition-none"
        onpointerenter={() => (activeId = s.id)}
      />
    {/each}
  </svg>
  <div aria-hidden="true" class="pointer-events-none absolute inset-[17%] flex flex-col items-center justify-center text-center">
    <span class="text-xl font-semibold tabular-nums tracking-[-0.02em]">
      {active ? percent(active) : moneyParts(total, currency).whole}
    </span>
    <span class="line-clamp-2 break-words text-[13px] text-subtle">{active?.name ?? note}</span>
    {#if active}<span class="text-[13px] tabular-nums text-muted-foreground">{formatMoney(active.total, currency)}</span>{/if}
  </div>
</div>

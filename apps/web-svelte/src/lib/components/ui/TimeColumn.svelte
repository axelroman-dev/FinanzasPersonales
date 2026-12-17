<script lang="ts">
  import { onDestroy } from "svelte";
  import { cn } from "@finanzas/client/utils";
  import { pad } from "#lib/dates.ts";

  /**
   * Columna de horas o minutos que da la vuelta: después del 59 sigue el 00 y
   * antes del 00, el 59. Se pintan tres copias y, al salir de la del medio, el
   * scroll salta una copia hacia atrás o adelante (no se nota: son iguales).
   * La opción elegida sube al inicio.
   */
  let {
    label,
    options,
    value,
    onChange,
    class: className,
  }: {
    label: string;
    options: number[];
    value: number;
    onChange: (value: number) => void;
    class?: string;
  } = $props();

  /** Copias de las opciones: el scroll se mantiene en la del medio */
  const COPIES = 3;
  let list = $state<HTMLDivElement | null>(null);
  let mounted = false;
  // Mientras se anima hasta la opción elegida no se salta de copia
  let animating: ReturnType<typeof setTimeout> | null = null;

  /** Alto de una copia y scroll que deja arriba cada opción de la primera */
  function measure() {
    const items = list?.querySelectorAll<HTMLElement>("[data-option]");
    if (!items || items.length < options.length * COPIES) return null;
    const first = items[0].offsetTop;
    return {
      copy: items[options.length].offsetTop - first,
      // 4 px de aire sobre la opción elegida
      offset: (i: number) => items[i].offsetTop - first - 4,
    };
  }

  function recenter() {
    const m = measure();
    if (!list || !m || animating) return;
    if (list.scrollTop < m.copy / 2) list.scrollTop += m.copy;
    else if (list.scrollTop >= m.copy * 2) list.scrollTop -= m.copy;
  }

  $effect(() => {
    const index = options.indexOf(value);
    const m = measure();
    if (!list || !m || index < 0) return;

    if (!mounted) {
      mounted = true;
      list.scrollTop = m.copy + m.offset(index);
      return;
    }

    // La copia de la opción más cercana a lo que se ve, para no recorrer
    // toda la lista (p. ej. del 59 al 00 que está justo abajo)
    const current = list.scrollTop;
    const candidates = Array.from({ length: COPIES }, (_, k) => k * m.copy + m.offset(index));
    let target = candidates.reduce((a, b) => (Math.abs(b - current) < Math.abs(a - current) ? b : a));
    // Pasarla a la copia del medio moviendo también el scroll actual
    const shift = target >= m.copy * 2 ? -m.copy : target < m.copy ? m.copy : 0;
    target += shift;

    if (animating) clearTimeout(animating);
    animating = setTimeout(() => {
      animating = null;
      recenter();
    }, 500);
    if (shift) list.scrollTop += shift;
    // scrollTo del contenedor y no scrollIntoView: este movería también el modal
    list.scrollTo({ top: target, behavior: "smooth" });
  });

  onDestroy(() => {
    if (animating) clearTimeout(animating);
  });
</script>

<div
  bind:this={list}
  role="group"
  aria-label={label}
  onscroll={recenter}
  class={cn(
    "relative flex-1 overflow-y-auto overscroll-contain px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
    className
  )}
>
  {#each { length: COPIES }, copy (copy)}
    {#each options as n (n)}
      <!-- Solo la copia del medio es accesible; las otras son de relleno -->
      {@const main = copy === 1}
      <button
        type="button"
        data-option
        aria-hidden={main ? undefined : true}
        tabindex={main ? undefined : -1}
        aria-pressed={main ? n === value : undefined}
        aria-label={main ? `${label} ${pad(n)}` : undefined}
        onclick={() => onChange(n)}
        class={cn(
          "flex h-9 w-full items-center justify-center rounded-md text-sm tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          n === value ? "bg-primary text-primary-foreground" : "hover:bg-secondary"
        )}
      >
        {pad(n)}
      </button>
    {/each}
  {/each}
</div>

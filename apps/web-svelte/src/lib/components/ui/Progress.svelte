<script lang="ts">
  import { cn } from "@finanzas/client/utils";

  let {
    value = 0,
    class: className,
    indicatorClass,
    indicatorColor,
  }: {
    value?: number;
    class?: string;
    indicatorClass?: string;
    /** Color del indicador (p. ej. el de una categoría) */
    indicatorColor?: string;
  } = $props();
</script>

<div
  role="progressbar"
  aria-valuemin={0}
  aria-valuemax={100}
  aria-valuenow={Math.round(value)}
  class={cn("relative h-2 w-full overflow-hidden rounded-full bg-secondary", className)}
>
  <div
    class={cn("h-full w-full flex-1 bg-primary transition-all", indicatorClass)}
    style:transform={`translateX(-${100 - Math.min(Math.max(value || 0, 0), 100)}%)`}
    style:background-color={indicatorColor}
  ></div>
</div>

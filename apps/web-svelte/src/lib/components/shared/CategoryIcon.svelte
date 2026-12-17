<script lang="ts">
  import { IconCategory } from "@tabler/icons-svelte-runes";
  import { cn } from "@finanzas/client/utils";
  import { CATEGORY_ICONS } from "#lib/category-icons.ts";

  /**
   * Icono de una categoría dentro de un círculo con su color. Si el nombre no
   * existe (sin icono, o uno viejo de un respaldo) se usa el genérico.
   */
  let {
    icon,
    color,
    size = "md",
    class: className,
  }: {
    icon: string | null | undefined;
    color: string | null | undefined;
    size?: "sm" | "md" | "lg";
    class?: string;
  } = $props();

  const Icon = $derived((icon && CATEGORY_ICONS[icon]) || IconCategory);
  const c = $derived(color ?? "#71717a");
</script>

<span
  class={cn(
    "inline-flex shrink-0 items-center justify-center rounded-full",
    size === "sm" && "h-5 w-5",
    size === "md" && "h-8 w-8",
    size === "lg" && "h-10 w-10",
    className
  )}
  style:background-color={`${c}26`}
  style:color={c}
>
  <Icon class={cn(size === "sm" && "h-3 w-3", size === "md" && "h-4 w-4", size === "lg" && "h-5 w-5")} stroke={1.75} />
</span>

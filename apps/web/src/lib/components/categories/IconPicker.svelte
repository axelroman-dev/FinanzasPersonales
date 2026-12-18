<script lang="ts">
  import { onMount } from "svelte";
  import { cn } from "@finanzas/client/utils";
  import { CATEGORY_ICON_GROUPS, CATEGORY_ICONS } from "#lib/category-icons.ts";

  /**
   * Selector de icono de Tabler: un cuadro con scroll con todos los iconos,
   * agrupados por tema bajo un título. Al abrir se desplaza al icono elegido.
   */
  let { value, onChange, color }: { value: string | null; onChange: (icon: string) => void; color: string } = $props();

  let box: HTMLDivElement;

  // Solo al montar: mover el scroll del cuadro (no el del modal) al elegido
  onMount(() => {
    const selected = box.querySelector<HTMLElement>("[aria-pressed=true]");
    if (selected) box.scrollTop = selected.offsetTop - box.clientHeight / 2;
  });
</script>

<div
  bind:this={box}
  class="relative max-h-60 min-w-0 overflow-y-auto overscroll-contain rounded-md border [scrollbar-color:hsl(var(--border))_transparent] [scrollbar-width:thin]"
>
  {#each CATEGORY_ICON_GROUPS as group (group.label)}
    <div role="group" aria-label={group.label}>
      <!-- Título fijo arriba mientras se recorre su grupo -->
      <p
        class="sticky top-0 z-10 border-b bg-background/95 px-2 py-1 text-xs font-medium text-muted-foreground backdrop-blur"
      >
        {group.label}
      </p>
      <div class="flex flex-wrap gap-1 p-2">
        {#each group.icons as name (name)}
          {@const Icon = CATEGORY_ICONS[name]}
          {@const selected = name === value}
          <button
            type="button"
            onclick={() => onChange(name)}
            aria-label={name}
            aria-pressed={selected}
            title={name}
            class={cn(
              "flex h-9 w-9 items-center justify-center rounded-md border transition-colors",
              selected
                ? "border-current"
                : "border-transparent text-muted-foreground hover:bg-secondary hover:text-foreground"
            )}
            style:color={selected ? color : undefined}
            style:background-color={selected ? `${color}26` : undefined}
          >
            <Icon class="h-5 w-5" stroke={1.75} />
          </button>
        {/each}
      </div>
    </div>
  {/each}
</div>

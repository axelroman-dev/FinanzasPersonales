<script lang="ts">
  import { cn } from "@finanzas/client/utils";
  import { setTheme, theme, type Theme } from "#lib/theme.svelte.ts";

  const OPTIONS: { value: Theme; label: string }[] = [
    { value: "dark", label: "Oscuro" },
    { value: "light", label: "Claro" },
    { value: "system", label: "Sistema" },
  ];
</script>

<fieldset>
  <legend class="sr-only">Tema</legend>
  <div class="grid max-w-sm grid-cols-3 gap-1 rounded-lg bg-secondary p-1">
    {#each OPTIONS as option (option.value)}
      <label
        class={cn(
          "flex h-10 cursor-pointer items-center justify-center rounded-sm text-sm font-medium text-muted-foreground transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
          theme.value === option.value && "bg-background text-foreground"
        )}
      >
        <input
          type="radio"
          name="theme"
          value={option.value}
          checked={theme.value === option.value}
          onchange={() => setTheme(option.value)}
          class="sr-only"
        />
        {option.label}
      </label>
    {/each}
  </div>
</fieldset>

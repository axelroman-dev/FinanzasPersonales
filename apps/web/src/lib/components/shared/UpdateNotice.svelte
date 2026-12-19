<script lang="ts">
  import { CircleArrowUp } from "@lucide/svelte";
  import { cn } from "@finanzas/client/utils";
  import type { UpdateInfo } from "@finanzas/api/lib/update-check";
  import WithTooltip from "./WithTooltip.svelte";

  /** Aviso para el admin: hay una versión más nueva del servidor */
  let { update, collapsed = false }: { update: UpdateInfo; collapsed?: boolean } = $props();

  const RELEASES_URL = "https://github.com/axelroman-dev/FinanzasPersonales/releases";
  const label = $derived(`Nueva versión disponible: v${update.latest}`);
</script>

<WithTooltip {collapsed} {label}>
  {#snippet children(props)}
    <a
      {...props}
      href={`${RELEASES_URL}/tag/v${update.latest}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={collapsed ? label : undefined}
      class={cn(
        "flex items-start gap-3 rounded-md bg-primary-soft p-3 text-sm transition-colors hover:bg-primary/20",
        collapsed && "justify-center p-2"
      )}
    >
      <CircleArrowUp class="mt-0.5 h-4 w-4 shrink-0 text-primary" />
      {#if !collapsed}
        <div class="min-w-0">
          <p class="font-medium">Nueva versión v{update.latest}</p>
          <p class="text-xs text-muted-foreground">
            Tienes la v{update.current}. Actualiza con <code class="font-mono">npm run prod:up</code>.
          </p>
        </div>
      {/if}
    </a>
  {/snippet}
</WithTooltip>

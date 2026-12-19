<script lang="ts">
  import { ArrowLeftRight, Receipt, Users, Wallet } from "@lucide/svelte";
  import { cn } from "@finanzas/client/utils";
  import Card from "#lib/components/ui/Card.svelte";
  import { createAdminStats } from "#lib/queries.ts";

  /** Conteos del panel de administración (ver /api/admin/stats) */
  const stats = createAdminStats();
</script>

{#if stats.error}
  <p class="text-sm text-destructive">No se pudieron cargar los datos: {stats.error.message}</p>
{:else if !stats.data}
  <div class="h-32 rounded-lg bg-muted animate-pulse" aria-busy="true"></div>
{:else}
  {@const items = [
    { label: "Usuarios totales", value: stats.data.users, icon: Users },
    { label: "Usuarios activos", value: stats.data.activeUsers, icon: Users },
    { label: "Cuentas", value: stats.data.accounts, icon: Wallet },
    { label: "Transacciones", value: stats.data.transactions, icon: ArrowLeftRight },
    { label: "Suscripciones", value: stats.data.subscriptions, icon: Receipt },
  ]}
  <div class="grid gap-4 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-3">
    {#each items as s (s.label)}
      <Card>
        <div class="flex space-y-1.5 p-6 pb-2 flex-row items-center justify-between">
          <div class={cn("text-lg font-semibold leading-none tracking-tight", "text-sm font-medium text-muted-foreground")}>
            {s.label}
          </div>
          <s.icon class="h-4 w-4 text-muted-foreground" />
        </div>
        <div class="p-6 pt-0">
          <p class="text-3xl font-bold">{s.value}</p>
        </div>
      </Card>
    {/each}
  </div>
{/if}

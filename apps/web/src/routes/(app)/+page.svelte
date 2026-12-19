<script lang="ts">
  import { cn, formatCurrency, formatShortDate } from "@finanzas/client/utils";
  import BarChart from "#lib/components/charts/BarChart.svelte";
  import PageError from "#lib/components/shared/PageError.svelte";
  import PageSkeleton from "#lib/components/shared/PageSkeleton.svelte";
  import RatesNotice from "#lib/components/shared/RatesNotice.svelte";
  import Badge from "#lib/components/ui/Badge.svelte";
  import Card from "#lib/components/ui/Card.svelte";
  import { createDashboard, createMe } from "#lib/queries.ts";

  /** Página de inicio: lee de la API (ver lib/queries/dashboard de la API) */
  const me = createMe();
  const dashboard = createDashboard();

  const error = $derived(me.error ?? dashboard.error);
</script>

{#if error}
  <PageError what="el resumen" {error} />
{:else if !me.data || !dashboard.data}
  <PageSkeleton />
{:else}
  {@const { balance, events, flow, unrecorded, rates } = dashboard.data}
  {@const money = (n: number) => formatCurrency(n, rates.base)}
  {@const totalIncome = flow.reduce((s, d) => s + d.income, 0)}
  {@const totalExpense = flow.reduce((s, d) => s + d.expense, 0)}
  <div class="p-4 sm:p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
    <div>
      <h1 class="page-title">Hola, {me.data.name.split(" ")[0]}</h1>
      <p class="text-muted-foreground">Resumen de tus finanzas</p>
    </div>

    <!-- Balance real -->
    <Card class="border-2">
      <div class="p-6 md:p-8">
        <div class="space-y-2">
          <p class="text-sm font-medium text-muted-foreground uppercase tracking-wider">Balance real</p>
          <p
            class="text-4xl sm:text-5xl xl:text-6xl font-bold tracking-tight tabular-nums break-words {balance.realBalance >= 0
              ? 'text-success'
              : 'text-destructive'}"
          >
            {money(balance.realBalance)}
          </p>
          <p class="text-sm text-muted-foreground pt-2">
            Dinero disponible {money(balance.cashAvailable)} − Deuda {money(balance.creditUsed)} − Suscripciones
            pendientes {money(balance.subscriptionsPending)}
          </p>
          {#if balance.msiMonthlyTotal > 0}
            <p class="text-sm text-muted-foreground">
              La deuda ya incluye tus compras a MSI. Mensualidades de este mes: {money(balance.msiMonthlyTotal)}
            </p>
          {/if}
          <RatesNotice {rates} />
        </div>
      </div>
    </Card>

    <!-- KPIs: en tablet (md) la barra lateral deja el contenido más angosto
         que en un celular grande, así que vuelve a una columna -->
    <div class="grid gap-4 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2 xl:grid-cols-3">
      {#snippet kpi(title: string, value: string, note: string, valueClass = "", cardClass = "")}
        <Card class={cardClass}>
          <!-- Las clases de CardHeader y CardTitle de apps/web, combinadas igual (cn) -->
          <div class={cn("flex flex-col space-y-1.5 p-6", "pb-2")}>
            <div class={cn("text-lg font-semibold leading-none tracking-tight", "text-sm font-medium text-muted-foreground")}>
              {title}
            </div>
          </div>
          <div class="p-6 pt-0">
            <p class="text-2xl font-bold tabular-nums break-words {valueClass}">{value}</p>
            <p class="text-xs text-muted-foreground mt-1">{note}</p>
          </div>
        </Card>
      {/snippet}
      {@render kpi("Dinero disponible", money(balance.cashAvailable), "Dédito + ahorro (vales excluidos)")}
      {@render kpi(
        "Deuda total",
        money(balance.creditUsed),
        `${balance.creditUsagePercent.toFixed(0)}% de uso global`,
        "text-destructive"
      )}
      {@render kpi(
        "Compromisos del mes",
        money(balance.subscriptionsPending + balance.msiMonthlyTotal),
        "Suscripciones pendientes + MSI",
        "text-warning",
        "sm:col-span-2 md:col-span-1 lg:col-span-2 xl:col-span-1"
      )}
    </div>

    <div class="grid gap-4 lg:grid-cols-3">
      <Card class="min-w-0 lg:col-span-2">
        <div class="flex flex-col space-y-1.5 p-6">
          <div class="text-lg font-semibold leading-none tracking-tight">Flujo del mes</div>
        </div>
        <div class="p-6 pt-0">
          <div class="flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground mb-2">
            <span>Ingresos: {money(totalIncome)}</span>
            <span>Gastos: {money(totalExpense)}</span>
            <!-- Ajustes de cuenta: no son ingreso ni gasto, pero muestran lo que faltó registrar -->
            {#if unrecorded.count > 0}
              <span class="text-warning" title="Neto de los ajustes de cuenta del mes; no se suma a ingresos ni gastos">
                Sin registrar: {money(unrecorded.net)}
              </span>
            {/if}
          </div>
          <BarChart
            data={flow}
            xKey="day"
            series={[
              { key: "income", name: "Ingresos", color: "rgb(var(--success))" },
              { key: "expense", name: "Gastos", color: "rgb(var(--destructive))" },
            ]}
            formatValue={money}
          />
        </div>
      </Card>

      <Card>
        <div class="flex flex-col space-y-1.5 p-6">
          <div class="text-lg font-semibold leading-none tracking-tight">Próximos eventos</div>
        </div>
        <div class="p-6 pt-0 space-y-3">
          {#if events.length === 0}
            <p class="text-sm text-muted-foreground">Sin eventos próximos</p>
          {/if}
          {#each events as ev, i (`${ev.accountId}-${ev.type}-${i}`)}
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <Badge variant={ev.type === "cutoff" ? "warning" : "secondary"}>
                  {ev.type === "cutoff" ? "Corte" : "Pago"}
                </Badge>
                <span class="text-sm truncate">{ev.accountName}</span>
              </div>
              <span class="text-xs text-muted-foreground whitespace-nowrap">{formatShortDate(ev.date)}</span>
            </div>
          {/each}
        </div>
      </Card>
    </div>

    <!-- Subtotales por tipo de cuenta -->
    <Card>
      <div class="flex flex-col space-y-1.5 p-6">
        <div class="text-lg font-semibold leading-none tracking-tight">Subtotales por tipo de cuenta</div>
      </div>
      <div class="p-6 pt-0">
        <div class="grid gap-4 grid-cols-2 xl:grid-cols-4">
          {#each [{ label: "Débito", value: balance.accountSubtotals.DEBIT, cls: "" }, { label: "Crédito (deuda)", value: balance.accountSubtotals.CREDIT, cls: "text-destructive" }, { label: "Ahorro", value: balance.accountSubtotals.SAVINGS, cls: "" }, { label: "Vales", value: balance.accountSubtotals.VOUCHER, cls: "text-muted-foreground" }] as sub (sub.label)}
            <div>
              <p class="text-xs text-muted-foreground">{sub.label}</p>
              <p class="text-lg font-semibold tabular-nums break-words {sub.cls}">{money(sub.value)}</p>
            </div>
          {/each}
        </div>
      </div>
    </Card>
  </div>
{/if}

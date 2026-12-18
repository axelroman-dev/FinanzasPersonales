<script lang="ts">
  import { page } from "$app/state";
  import { cn, formatCurrency } from "@finanzas/client/utils";
  import { dateParam } from "@finanzas/shared/search-params";
  import CategoryList from "#lib/components/reports/CategoryList.svelte";
  import ReportFilters from "#lib/components/reports/ReportFilters.svelte";
  import { monthsRange } from "#lib/components/reports/range.ts";
  import PageError from "#lib/components/shared/PageError.svelte";
  import PageSkeleton from "#lib/components/shared/PageSkeleton.svelte";
  import RatesNotice from "#lib/components/shared/RatesNotice.svelte";
  import Card from "#lib/components/ui/Card.svelte";
  import { createReport } from "#lib/queries.ts";

  /** Página de Reportes: lee de la API con las fechas de la URL (por defecto, el mes actual) */
  const defaults = monthsRange(1);
  const from = $derived(dateParam(page.url.searchParams.get("from") ?? undefined) ?? defaults.from);
  const to = $derived(dateParam(page.url.searchParams.get("to") ?? undefined) ?? defaults.to);

  const report = createReport(() => ({ from, to }));
</script>

{#if report.error}
  <PageError what="el reporte" error={report.error} width="max-w-6xl" />
{:else if !report.data}
  <PageSkeleton width="max-w-6xl" />
{:else}
  {@const { expenses, incomes, unrecorded, rates } = report.data}
  {@const currency = rates.base}
  {@const totalExpense = expenses.reduce((s, e) => s + e.total, 0)}
  {@const totalIncome = incomes.reduce((s, i) => s + i.total, 0)}
  {@const net = totalIncome - totalExpense}
  {@const kpis = [
    { label: "Total ingresos", value: totalIncome, color: "text-emerald-400", class: "" },
    { label: "Total gastos", value: totalExpense, color: "text-red-400", class: "" },
    {
      label: "Balance del período",
      value: net,
      color: net >= 0 ? "text-emerald-400" : "text-red-400",
      class: "sm:col-span-2 md:col-span-1 lg:col-span-2 xl:col-span-1",
    },
  ]}
  <div class="p-4 sm:p-6 md:p-8 space-y-6 max-w-6xl mx-auto">
    <div>
      <h1 class="text-2xl sm:text-3xl font-bold tracking-tight">Reportes</h1>
      <p class="text-muted-foreground">En qué se va y de dónde viene tu dinero</p>
    </div>

    <ReportFilters {from} {to} defaultFrom={defaults.from} defaultTo={defaults.to} />
    <RatesNotice {rates} />

    <div class="grid gap-4 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2 xl:grid-cols-3">
      {#each kpis as kpi (kpi.label)}
        <Card class={kpi.class}>
          <div class="flex flex-col space-y-1.5 p-6 pb-2">
            <div class={cn("text-lg font-semibold leading-none tracking-tight", "text-sm font-medium text-muted-foreground")}>
              {kpi.label}
            </div>
          </div>
          <div class="p-6 pt-0">
            <p class="text-2xl font-bold {kpi.color}">{formatCurrency(kpi.value, currency)}</p>
          </div>
        </Card>
      {/each}
    </div>

    <!-- Ajustes de cuenta: no entran en los totales, pero muestran lo que faltó registrar -->
    {#if unrecorded.count > 0}
      <Card>
        <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 p-4">
          <div>
            <p class="text-sm font-medium">Sin registrar</p>
            <p class="text-xs text-muted-foreground">
              {unrecorded.count === 1 ? "1 ajuste de cuenta" : `${unrecorded.count} ajustes de cuenta`} en el período;
              no se suman a ingresos ni gastos
            </p>
          </div>
          <p class="text-xl font-bold tabular-nums text-amber-400">{formatCurrency(unrecorded.net, currency)}</p>
        </div>
      </Card>
    {/if}

    <div class="grid gap-4 lg:grid-cols-2">
      <CategoryList
        title="Gastos por categoría"
        items={expenses}
        emptyText="No hay gastos en este período"
        negative
        {currency}
      />
      <CategoryList
        title="Ingresos por categoría"
        items={incomes}
        emptyText="No hay ingresos en este período"
        negative={false}
        {currency}
      />
    </div>
  </div>
{/if}

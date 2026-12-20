<script lang="ts">
  import { page } from "$app/state";
  import { dateParam } from "@finanzas/shared/search-params";
  import CategoryReport from "#lib/components/reports/CategoryReport.svelte";
  import { monthsRange } from "#lib/components/reports/range.ts";
  import ReportFilters from "#lib/components/reports/ReportFilters.svelte";
  import Amount from "#lib/components/shared/Amount.svelte";
  import PageError from "#lib/components/shared/PageError.svelte";
  import PageSkeleton from "#lib/components/shared/PageSkeleton.svelte";
  import RatesNotice from "#lib/components/shared/RatesNotice.svelte";
  import NewTransactionFab from "#lib/components/transactions/NewTransactionFab.svelte";
  import { createReport, createTransactionFormOptions } from "#lib/queries.ts";

  /** Página de Reportes: lee de la API con las fechas de la URL (por defecto, el mes actual) */
  const defaults = monthsRange(1);
  const from = $derived(dateParam(page.url.searchParams.get("from") ?? undefined) ?? defaults.from);
  const to = $derived(dateParam(page.url.searchParams.get("to") ?? undefined) ?? defaults.to);

  const report = createReport(() => ({ from, to }));
  // Solo para registrar movimientos: la página no lo espera
  const formOptions = createTransactionFormOptions();
</script>

{#if report.error}
  <PageError what="el reporte" error={report.error} />
{:else if !report.data}
  <PageSkeleton />
{:else}
  {@const { expenses, incomes, unrecorded, rates } = report.data}
  {@const currency = rates.base}
  {@const expense = expenses.reduce((s, e) => s + e.total, 0)}
  {@const income = incomes.reduce((s, i) => s + i.total, 0)}
  {@const saved = income - expense}
  {@const rate = income > 0 ? (saved / income) * 100 : null}
  <div class="mx-auto max-w-[1136px] space-y-6 px-5 pb-28 pt-6 lg:space-y-8 lg:px-12 lg:pb-14 lg:pt-10">
    <header class="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
      <h1 class="page-title">Reportes</h1>
      <ReportFilters {from} {to} />
    </header>

    <div class="space-y-8 transition-opacity lg:space-y-10 {report.isPlaceholderData ? 'opacity-60' : ''}">
      <div class="space-y-5 lg:border-b lg:pb-8">
        <dl class="grid grid-cols-3 gap-3 lg:grid-cols-4 lg:gap-6">
          {#snippet indicator(label: string, value: number, sign: "auto" | "always", color: string)}
            <div class="min-w-0 space-y-1">
              <dt class="text-xs text-subtle lg:font-semibold lg:uppercase lg:tracking-[0.08em]">
                {label}{#if label === "Ahorro" && rate !== null}<span class="lg:hidden">{" "}· {rate.toFixed(0)}%</span>{/if}
              </dt>
              <dd class="break-words text-[13px] font-semibold min-[360px]:text-base lg:text-xl lg:tracking-[-0.02em] xl:text-[26px] xl:leading-9 {color}">
                <Amount {value} {currency} {sign} centsClass="hidden sm:inline" />
              </dd>
            </div>
          {/snippet}
          {@render indicator("Ingresos", income, "always", income > 0 ? "text-success" : "")}
          {@render indicator("Gastos", -expense, "auto", "")}
          {@render indicator("Ahorro", saved, "auto", saved < 0 ? "text-destructive" : "")}
          <div class="hidden min-w-0 space-y-1 lg:block">
            <dt class="text-xs font-semibold uppercase tracking-[0.08em] text-subtle">Tasa de ahorro</dt>
            <dd class="text-xl font-semibold tabular-nums tracking-[-0.02em] xl:text-[26px] xl:leading-9">
              {#if rate === null}<span title="Sin ingresos en el periodo">—</span>{:else}{rate.toFixed(1).replace("-", "−")}%{/if}
            </dd>
          </div>
        </dl>

        <!-- Ajustes de cuenta: no entran en los totales, pero muestran lo que faltó registrar -->
        {#if unrecorded.count > 0}
          <p class="text-[13px] text-subtle">
            <span class="font-medium text-warning">
              Sin registrar: <Amount value={unrecorded.net} {currency} sign="always" />
            </span>
            en {unrecorded.count === 1 ? "1 ajuste de cuenta" : `${unrecorded.count} ajustes de cuenta`}. No se suma a
            ingresos ni gastos.
          </p>
        {/if}
        <RatesNotice {rates} />
      </div>

      <CategoryReport
        title="Gastos por categoría"
        type="EXPENSE"
        items={expenses}
        emptyText="No hay gastos en este periodo"
        {currency}
        {from}
        {to}
      />
      <div class="border-t pt-8 lg:pt-10">
        <CategoryReport
          title="Ingresos por categoría"
          type="INCOME"
          items={incomes}
          emptyText="No hay ingresos en este periodo"
          {currency}
          {from}
          {to}
        />
      </div>
    </div>
  </div>
  {#if formOptions.data && formOptions.data.accounts.length > 0}<NewTransactionFab options={formOptions.data} />{/if}
{/if}

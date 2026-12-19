<script lang="ts">
  import { Plus, Wallet } from "@lucide/svelte";
  import AccountDialog from "#lib/components/accounts/AccountDialog.svelte";
  import AccountTypesTable from "#lib/components/dashboard/AccountTypesTable.svelte";
  import CardDatesList from "#lib/components/dashboard/CardDatesList.svelte";
  import { percentChange } from "#lib/components/dashboard/dashboard.ts";
  import FlowChart from "#lib/components/dashboard/FlowChart.svelte";
  import Amount from "#lib/components/shared/Amount.svelte";
  import PageError from "#lib/components/shared/PageError.svelte";
  import PageSkeleton from "#lib/components/shared/PageSkeleton.svelte";
  import RatesNotice from "#lib/components/shared/RatesNotice.svelte";
  import { initials } from "#lib/components/shared/sidebar.ts";
  import NewTransactionFab from "#lib/components/transactions/NewTransactionFab.svelte";
  import TransactionDialog from "#lib/components/transactions/TransactionDialog.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import { createDashboard, createMe, createTransactionFormOptions } from "#lib/queries.ts";

  /** Página de inicio: lee de la API (ver lib/queries/dashboard de la API) */
  const me = createMe();
  const dashboard = createDashboard();
  // Solo para registrar movimientos: la página no lo espera
  const formOptions = createTransactionFormOptions();

  const error = $derived(me.error ?? dashboard.error);

  const monthName = (year: number, month: number, style: "long" | "short") =>
    new Intl.DateTimeFormat("es-MX", { month: style }).format(new Date(year, month - 1, 1));

  const todayText = $derived.by(() => {
    if (!dashboard.data) return "";
    const { year, month, day } = dashboard.data.period;
    const date = new Date(year, month - 1, day);
    const weekday = new Intl.DateTimeFormat("es-MX", { weekday: "long" }).format(date);
    return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${day} de ${monthName(year, month, "long")} de ${year}`;
  });
</script>

{#if error}
  <PageError what="el resumen" {error} />
{:else if !me.data || !dashboard.data}
  <PageSkeleton />
{:else}
  {@const { balance, events, flow, period, previous, unrecorded, rates } = dashboard.data}
  {@const currency = rates.base}
  {@const { incomeCum: income, expenseCum: expense } = flow[period.day - 1]}
  {@const saved = income - expense}
  {@const lastMonth = monthName(period.year, period.month - 1, "short")}
  {@const hasAccounts = balance.accountTypes.length > 0}
  {@const options = formOptions.data}
  <div class="mx-auto max-w-[1136px] space-y-8 px-5 pb-28 pt-6 lg:space-y-10 lg:px-12 lg:pb-14 lg:pt-10">
    <header class="flex items-center justify-between gap-4">
      <div class="min-w-0">
        <h1 class="page-title break-words">Hola, {me.data.name.split(" ")[0]}</h1>
        <p class="mt-1 text-[13px] text-subtle lg:text-sm">{todayText}</p>
      </div>
      {#if hasAccounts}
        {#if options}
          <TransactionDialog mode="create" {options}>
            {#snippet trigger(props)}
              <Button {...props} class="hidden shrink-0 lg:inline-flex"><Plus class="h-4 w-4" />Nuevo movimiento</Button>
            {/snippet}
          </TransactionDialog>
        {:else}
          <Button disabled class="hidden shrink-0 lg:inline-flex"><Plus class="h-4 w-4" />Nuevo movimiento</Button>
        {/if}
      {/if}
      <a
        href="/profile/"
        aria-label="Mi perfil"
        class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold lg:hidden"
      >
        {initials(me.data.name)}
      </a>
    </header>

    {#if !hasAccounts}
      <section class="mx-auto flex max-w-sm flex-col items-center gap-2 py-12 text-center lg:py-20" aria-labelledby="first-use">
        <div class="mb-2 flex h-14 w-14 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <Wallet class="h-6 w-6" strokeWidth={1.6} />
        </div>
        <h2 id="first-use" class="text-lg font-semibold">Agrega tu primera cuenta</h2>
        <p class="text-[15px] leading-[22px] text-muted-foreground">
          Con tus cuentas y tarjetas calculamos tu balance real: lo que tienes menos lo que debes.
        </p>
        <AccountDialog mode="create" currencies={me.data.currencies}>
          {#snippet trigger(props)}
            <Button {...props} class="mt-3 w-full">Agregar cuenta</Button>
          {/snippet}
        </AccountDialog>
        <a href="/profile/" class="flex min-h-11 items-center text-sm font-medium text-primary hover:underline">Importar mis datos</a>
      </section>
    {:else}
      <div class="flex flex-wrap items-end gap-x-10 gap-y-7 lg:border-b lg:pb-10">
        <section aria-labelledby="real-balance" class="min-w-0 flex-[1_1_400px]">
          <h2 id="real-balance" class="text-sm font-medium text-muted-foreground">Balance real</h2>
          <p class="mt-1 break-words text-[2.75rem] font-semibold leading-[3.125rem] tracking-[-0.035em] lg:mt-1.5 lg:text-[4rem] lg:leading-[4.25rem]">
            <Amount
              value={balance.realBalance}
              {currency}
              class={balance.realBalance < 0 ? "text-destructive" : ""}
              centsClass={balance.realBalance < 0 ? "" : "text-subtle"}
            />
          </p>
          <dl class="mt-4 flex flex-col gap-2 text-sm lg:mt-5 lg:flex-row lg:flex-wrap lg:gap-x-7">
            {#each [{ label: "Dinero en cuentas", value: balance.cashAvailable }, { label: "Deuda de tarjetas", value: -balance.creditUsed }, { label: "Suscripciones", value: -balance.subscriptionsPending }] as item (item.label)}
              <div class="flex justify-between gap-3 lg:flex-col lg:gap-0.5">
                <dt class="text-subtle">{item.label}</dt>
                <dd class="font-medium lg:font-semibold"><Amount value={item.value} {currency} /></dd>
              </div>
            {/each}
          </dl>
          {#if balance.msiMonthlyTotal > 0}
            <p class="mt-3 text-[13px] text-subtle">
              La deuda ya incluye tus compras a MSI. Mensualidades de este mes:
              <Amount value={balance.msiMonthlyTotal} {currency} />
            </p>
          {/if}
          {#if rates.missing.length > 0}<div class="mt-3"><RatesNotice {rates} /></div>{/if}
        </section>

        {#snippet change(current: number, before: number, upIsGood: boolean)}
          {@const percent = percentChange(current, before)}
          {#if percent === null}
            <span class="text-subtle">Sin datos de {lastMonth}</span>
          {:else if Math.abs(percent) < 0.05}
            <span class="text-muted-foreground">Igual que en {lastMonth}</span>
          {:else}
            <span
              class={percent > 0 === upIsGood ? "text-success" : "text-destructive"}
              title="Contra los mismos días de {monthName(period.year, period.month - 1, 'long')}"
            >
              {percent > 0 ? "↑" : "↓"}
              {Math.abs(percent).toFixed(1)}% <span class="whitespace-nowrap">vs. {lastMonth}</span>
            </span>
          {/if}
        {/snippet}
        {#snippet indicator(label: string, value: number, sign: "auto" | "always")}
          <p class="text-xs text-subtle lg:font-semibold lg:uppercase lg:tracking-[0.08em]">{label}</p>
          <p class="break-words text-[13px] font-semibold min-[360px]:text-[15px] lg:text-lg lg:tracking-[-0.01em] xl:text-xl">
            <Amount {value} {currency} {sign} centsClass="hidden sm:inline" />
          </p>
        {/snippet}
        <section
          aria-label="Lo que va de {monthName(period.year, period.month, 'long')}"
          class="grid min-w-0 flex-[1_1_440px] grid-cols-3 divide-x rounded-lg border lg:gap-5 lg:divide-x-0 lg:border-0 [&>div]:min-w-0 [&>div]:space-y-1 [&>div]:px-3 [&>div]:py-3.5 lg:[&>div]:space-y-1.5 lg:[&>div]:p-0"
        >
          <div>
            {@render indicator("Ingresos", income, "always")}
            <p class="text-xs lg:text-[13px]">{@render change(income, previous.income, true)}</p>
          </div>
          <div>
            {@render indicator("Gastos", -expense, "auto")}
            <p class="text-xs lg:text-[13px]">{@render change(expense, previous.expense, false)}</p>
          </div>
          <div>
            {@render indicator("Ahorro", saved, "auto")}
            <p class="text-xs text-muted-foreground lg:text-[13px]">
              {income > 0 ? `${((saved / income) * 100).toFixed(0)}% de tus ingresos` : "Sin ingresos este mes"}
            </p>
          </div>
        </section>
      </div>

      <div class="flex flex-col-reverse gap-8 xl:flex-row xl:gap-10">
        <section aria-labelledby="flow" class="min-w-0 xl:flex-[2]">
          <div class="mb-4 flex items-baseline justify-between gap-3">
            <h2 id="flow" class="text-[17px] font-semibold">Flujo de {monthName(period.year, period.month, "long")}</h2>
            <span class="text-[13px] text-subtle">Acumulado diario</span>
          </div>
          {#if income > 0 || expense > 0}
            <FlowChart {flow} {period} {currency} />
          {:else}
            <p class="py-3 text-sm text-muted-foreground">Aún no registras ingresos ni gastos este mes</p>
          {/if}
          <!-- Ajustes de cuenta: no son ingreso ni gasto, pero muestran lo que faltó registrar -->
          {#if unrecorded.count > 0}
            <p class="mt-3 text-[13px] text-warning" title="Neto de los ajustes de cuenta del mes; no se suma a ingresos ni gastos">
              Sin registrar: <Amount value={unrecorded.net} {currency} />
            </p>
          {/if}
        </section>

        <section aria-labelledby="card-dates" class="min-w-0 xl:flex-1">
          <div class="mb-1 flex items-baseline justify-between gap-3">
            <h2 id="card-dates" class="text-[17px] font-semibold">Próximos cortes y pagos</h2>
            {#if events.length > 0}<span class="shrink-0 text-[13px] text-subtle">Deuda total</span>{/if}
          </div>
          <CardDatesList {events} {options} />
        </section>
      </div>

      <section aria-labelledby="account-types">
        <div class="mb-1 flex items-baseline justify-between gap-3 sm:mb-3">
          <h2 id="account-types" class="text-[17px] font-semibold">Por tipo de cuenta</h2>
          <a href="/accounts/" class="text-sm text-primary hover:underline">Ver cuentas</a>
        </div>
        <AccountTypesTable {balance} {currency} />
        {#if rates.missing.length === 0}<div class="mt-4"><RatesNotice {rates} /></div>{/if}
      </section>
    {/if}
  </div>
  {#if hasAccounts && options}<NewTransactionFab {options} />{/if}
{/if}

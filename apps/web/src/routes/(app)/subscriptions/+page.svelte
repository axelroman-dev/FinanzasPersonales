<script lang="ts">
  import { Dialog } from "bits-ui";
  import { Check, ChevronLeft, Clock, Plus, Repeat } from "@lucide/svelte";
  import type { SubscriptionDTO } from "@finanzas/api/lib/queries/subscriptions";
  import Amount from "#lib/components/shared/Amount.svelte";
  import PageError from "#lib/components/shared/PageError.svelte";
  import PageSkeleton from "#lib/components/shared/PageSkeleton.svelte";
  import RatesNotice from "#lib/components/shared/RatesNotice.svelte";
  import SubscriptionForm from "#lib/components/subscriptions/SubscriptionForm.svelte";
  import SubscriptionList from "#lib/components/subscriptions/SubscriptionList.svelte";
  import NewTransactionFab from "#lib/components/transactions/NewTransactionFab.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import { createAccounts, createCategories, createMe, createSubscriptions, createTransactionFormOptions } from "#lib/queries.ts";

  /** Página de Suscripciones: lee de la API (ver lib/queries/subscriptions de la API) */
  const me = createMe();
  const subs = createSubscriptions();
  const accounts = createAccounts();
  const categories = createCategories();
  // Solo para registrar movimientos: la página no lo espera
  const formOptions = createTransactionFormOptions();

  const error = $derived(me.error ?? subs.error ?? accounts.error ?? categories.error);
  let form = $state<{ editing?: SubscriptionDTO } | null>(null);
  const close = () => (form = null);

  const cell = "min-w-0 space-y-1 bg-background p-3.5 lg:p-0";
  const label = "text-xs text-subtle lg:whitespace-nowrap lg:font-semibold lg:uppercase lg:tracking-[0.03em] xl:tracking-[0.08em]";
  const value = "break-words text-[17px] font-semibold tracking-[-0.02em] lg:text-xl xl:text-[26px] xl:leading-9";
  const note = "text-[13px] max-lg:hidden";
</script>

{#if error}
  <PageError what="las suscripciones" {error} />
{:else if !me.data || !subs.data || !accounts.data || !categories.data}
  <PageSkeleton />
{:else}
  {@const { subscriptions, summary, realBalance, rates } = subs.data}
  {@const currency = rates.base}
  {@const active = subscriptions.filter((s) => s.isActive)}
  {@const paid = active.filter((s) => s.monthStatus === "PAID").length}
  {@const pending = active.filter((s) => s.monthStatus === "PENDING").length}
  <div class="mx-auto max-w-[1136px] space-y-7 px-5 pb-28 pt-6 lg:space-y-8 lg:px-12 lg:pb-14 lg:pt-10">
    <header class="flex items-center justify-between gap-4">
      <div class="flex min-w-0 items-center gap-1">
        <a
          href="/more/"
          aria-label="Volver a Más"
          class="-ml-2.5 flex h-11 w-9 shrink-0 items-center justify-center text-muted-foreground lg:hidden"
        >
          <ChevronLeft class="h-5 w-5" />
        </a>
        <div class="min-w-0">
          <h1 class="page-title">Suscripciones</h1>
          <p class="mt-1 text-[13px] text-subtle lg:text-sm">Se registran solas en su fecha de cobro.</p>
        </div>
      </div>
      {#if subscriptions.length > 0}
        <Button
          variant="outline"
          aria-label="Nueva suscripción"
          class="shrink-0 max-sm:w-11 max-sm:px-0"
          onclick={() => (form = {})}
        >
          <Plus class="h-4 w-4" /><span class="max-sm:hidden">Nueva suscripción</span>
        </Button>
      {/if}
    </header>

    {#if subscriptions.length === 0}
      <div class="flex flex-col items-center gap-2 py-14 text-center">
        <div class="mb-2 flex h-14 w-14 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
          <Repeat class="h-6 w-6" strokeWidth={1.6} />
        </div>
        <h2 class="text-lg font-semibold">No tienes suscripciones</h2>
        <p class="text-[15px] text-muted-foreground">Agrega tus cargos recurrentes para ver cuánto pesan en tu balance.</p>
        <Button class="mt-3" onclick={() => (form = {})}><Plus class="h-4 w-4" />Agregar primera</Button>
      </div>
    {:else}
      <div class="space-y-3 lg:border-b lg:pb-8">
        <dl class="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-4 lg:gap-6 lg:rounded-none lg:border-0 lg:bg-transparent">
          <div class={cell}>
            <dt class={label}>Total activo</dt>
            <dd>
              <Amount value={summary.activeTotal} {currency} class="block {value}" />
              <p class="{note} text-subtle">al mes · {active.length === 1 ? "1 activa" : `${active.length} activas`}</p>
            </dd>
          </div>
          <div class={cell}>
            <dt class={label}>Ya pagado</dt>
            <dd>
              <Amount value={summary.paidTotal} {currency} class="block {value}" />
              <p class="{note} {paid > 0 ? 'text-success' : 'text-subtle'}">
                {#if paid > 0}<Check class="mr-0.5 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />{/if}
                {paid === 1 ? "1 cobro" : `${paid} cobros`} este mes
              </p>
            </dd>
          </div>
          <div class={cell}>
            <dt class={label}>Pendiente</dt>
            <dd>
              <Amount value={summary.pendingTotal} {currency} class="block {value}" />
              <p class="{note} {pending > 0 ? 'text-warning' : 'text-subtle'}">
                {#if pending > 0}<Clock class="mr-0.5 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />{/if}
                {pending === 1 ? "1 cobro" : `${pending} cobros`} este mes
              </p>
            </dd>
          </div>
          <div class={cell}>
            <dt class={label}>Balance tras pagar</dt>
            <dd>
              <Amount value={realBalance} {currency} class="block {value} {realBalance < 0 ? 'text-destructive' : ''}" />
              <!-- El balance real ya tiene restado lo pendiente -->
              <p class="{note} text-subtle">tu balance real</p>
            </dd>
          </div>
        </dl>
        {#if active.some((s) => s.frequency === "YEARLY")}
          <p class="text-[13px] text-subtle">
            Las anuales suman 1/12 de su monto al total activo, y solo cuentan como pendientes en su mes.
          </p>
        {/if}
        <RatesNotice {rates} />
      </div>

      <SubscriptionList {subscriptions} onEdit={(editing) => (form = { editing })} />
    {/if}
  </div>

  <Dialog.Root bind:open={() => form !== null, (open) => !open && close()}>
    {#if form}
      <SubscriptionForm
        accounts={accounts.data}
        categories={categories.data}
        currencies={me.data.currencies}
        subscription={form.editing}
        onClose={close}
      />
    {/if}
  </Dialog.Root>
  {#if formOptions.data && formOptions.data.accounts.length > 0}<NewTransactionFab options={formOptions.data} />{/if}
{/if}

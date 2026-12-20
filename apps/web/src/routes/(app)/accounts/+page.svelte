<script lang="ts">
  import { Dialog } from "bits-ui";
  import { Pencil, Plus, Wallet } from "@lucide/svelte";
  import type { AccountDTO } from "@finanzas/api/lib/queries/accounts";
  import { ACCOUNT_TYPE_LABEL, ACCOUNT_TYPE_ORDER } from "@finanzas/shared/account-types";
  import { fromSnapshot, ratesInfo } from "@finanzas/shared/converter";
  import AccountDialog from "#lib/components/accounts/AccountDialog.svelte";
  import AccountForm from "#lib/components/accounts/AccountForm.svelte";
  import { joinNames } from "#lib/components/accounts/accounts.ts";
  import ArchivedAccounts from "#lib/components/accounts/ArchivedAccounts.svelte";
  import CreditCards from "#lib/components/accounts/CreditCards.svelte";
  import Amount from "#lib/components/shared/Amount.svelte";
  import PageError from "#lib/components/shared/PageError.svelte";
  import PageSkeleton from "#lib/components/shared/PageSkeleton.svelte";
  import RatesNotice from "#lib/components/shared/RatesNotice.svelte";
  import NewTransactionFab from "#lib/components/transactions/NewTransactionFab.svelte";
  import TransactionForm from "#lib/components/transactions/TransactionForm.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import { formatMoney } from "#lib/money.ts";
  import { createAccounts, createArchivedAccounts, createMe, createRates, createTransactionFormOptions, useRefreshData } from "#lib/queries.ts";

  const me = createMe();
  const accounts = createAccounts();
  const archived = createArchivedAccounts();
  const rates = createRates();
  // Solo para registrar movimientos: la página no lo espera
  const formOptions = createTransactionFormOptions();
  const refreshData = useRefreshData();

  const error = $derived(me.error ?? accounts.error ?? archived.error ?? rates.error);
  let editing = $state<AccountDTO | null>(null);
  let paying = $state<AccountDTO | null>(null);

  /**
   * Las cuentas por tipo, con sus subtotales en la moneda principal. Se
   * calcula aquí, antes de pintar: la nota del tipo de cambio lee qué monedas
   * no se pudieron convertir al sumar.
   */
  const view = $derived.by(() => {
    if (!accounts.data || !archived.data || !rates.data) return null;
    const converter = fromSnapshot(rates.data);
    const sum = (list: AccountDTO[], amount = (a: AccountDTO) => a.balance) =>
      list.reduce((s, a) => s + converter.toBase(amount(a), a.currency), 0);

    const cards = accounts.data.filter((a) => a.type === "CREDIT");
    const withMsi = cards.filter((a) => a.msiPending > 0);
    const groups = ACCOUNT_TYPE_ORDER.filter((type) => type !== "CREDIT")
      .map((type) => {
        const list = accounts.data.filter((a) => a.type === type);
        return { type, list, subtotal: sum(list) };
      })
      .filter((g) => g.list.length > 0);
    return {
      cards,
      debt: sum(cards),
      msi: { total: sum(withMsi, (a) => a.msiPending), names: joinNames(withMsi.map((a) => a.name)) },
      groups,
      // Lo mismo que el «dinero disponible» y la deuda del Dashboard: las
      // archivadas siguen contando
      totalDebt: sum([...cards, ...archived.data.filter((a) => a.type === "CREDIT")]),
      available: sum([...accounts.data, ...archived.data].filter((a) => a.type !== "CREDIT" && a.includeInBalance)),
      /** En la moneda principal; null si es la misma o no hay tipo de cambio */
      converted: (a: AccountDTO) =>
        a.currency !== converter.base && converter.rate(a.currency, converter.base) !== null
          ? converter.toBase(a.balance, a.currency)
          : null,
      rates: ratesInfo(converter),
    };
  });
</script>

{#if error}
  <PageError what="las cuentas" {error} />
{:else if !me.data || !accounts.data || !archived.data || !view}
  <PageSkeleton />
{:else}
  {@const currencies = me.data.currencies}
  {@const primary = view.rates.base}
  {@const options = formOptions.data}
  <div class="mx-auto max-w-[1136px] space-y-8 px-5 pb-28 pt-6 lg:space-y-10 lg:px-12 lg:pb-14 lg:pt-10">
    <header class="flex items-center justify-between gap-4">
      <div class="min-w-0">
        <h1 class="page-title">Cuentas</h1>
        {#if accounts.data.length + archived.data.length > 0}
          <p class="mt-1 flex flex-wrap gap-x-4 text-[13px] text-subtle lg:text-sm">
            <span>En cuentas <Amount value={view.available} currency={primary} class="font-semibold text-foreground" /></span>
            {#if view.cards.length > 0 || view.totalDebt !== 0}
              <span>
                Deuda de tarjetas
                <Amount
                  value={-view.totalDebt}
                  currency={primary}
                  class="font-semibold {view.totalDebt > 0 ? 'text-destructive' : 'text-foreground'}"
                />
              </span>
            {/if}
          </p>
        {/if}
      </div>
      {#if accounts.data.length > 0}
        <AccountDialog mode="create" {currencies}>
          {#snippet trigger(props)}
            <Button {...props} variant="outline" aria-label="Nueva cuenta" class="shrink-0 max-sm:w-11 max-sm:px-0">
              <Plus class="h-4 w-4" /><span class="max-sm:hidden">Nueva cuenta</span>
            </Button>
          {/snippet}
        </AccountDialog>
      {/if}
    </header>

    {#if accounts.data.length === 0}
      <div class="flex flex-col items-center gap-2 py-14 text-center">
        <div class="mb-2 flex h-14 w-14 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
          <Wallet class="h-6 w-6" strokeWidth={1.6} />
        </div>
        <h2 class="text-lg font-semibold">{archived.data.length > 0 ? "No tienes cuentas activas" : "No tienes cuentas aún"}</h2>
        <p class="text-[15px] text-muted-foreground">Agrega tu cuenta de débito, tu efectivo o tus tarjetas.</p>
        <AccountDialog mode="create" {currencies}>
          {#snippet trigger(props)}
            <Button {...props} class="mt-3"><Plus class="h-4 w-4" />{archived.data.length > 0 ? "Nueva cuenta" : "Crear primera cuenta"}</Button>
          {/snippet}
        </AccountDialog>
      </div>
    {/if}

    {#if view.cards.length > 0}
      <section>
        {@render heading("Tarjetas de crédito", -view.debt, view.debt > 0 ? "text-destructive" : "", false)}
        <CreditCards
          cards={view.cards}
          canPay={!!options && accounts.data.some((a) => a.type !== "CREDIT")}
          onEdit={(a) => (editing = a)}
          onPay={(a) => (paying = a)}
        />
        {#if view.msi.total > 0}
          <p class="mt-3 text-[13px] text-subtle">
            Incluye {formatMoney(view.msi.total, primary)} de mensualidades sin intereses que aún no llegan, en {view.msi.names}.
          </p>
        {/if}
      </section>
    {/if}

    {#if view.groups.length > 0}
      <div class="grid gap-x-12 gap-y-8 lg:grid-cols-2 lg:gap-y-10">
        {#each view.groups as group (group.type)}
          <section class="min-w-0">
            {@render heading(ACCOUNT_TYPE_LABEL[group.type], group.subtotal, "")}
            <div class="divide-y border-b">
              {#each group.list as account (account.id)}
                {@const converted = view.converted(account)}
                <div
                  role="group"
                  aria-label={account.name}
                  class="relative flex min-h-[57px] items-center gap-3 py-2 hover:bg-secondary/40"
                >
                  <button
                    type="button"
                    onclick={() => (editing = account)}
                    aria-label="Editar {account.name}"
                    class="absolute inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  ></button>
                  <div class="min-w-0 flex-1">
                    <p class="break-words text-[15px] font-medium">{account.name}</p>
                    {#if !account.includeInBalance}
                      <p class="text-[13px] text-subtle">No cuenta en el balance</p>
                    {/if}
                  </div>
                  <div class="shrink-0 text-right">
                    <Amount
                      value={converted ?? account.balance}
                      currency={converted === null ? account.currency : primary}
                      class="text-[15px] font-semibold"
                    />
                    {#if converted !== null}
                      <p class="text-[13px] tabular-nums text-subtle">{formatMoney(account.balance, account.currency)}</p>
                    {/if}
                  </div>
                  <Pencil class="h-3.5 w-3.5 shrink-0 text-subtle" aria-hidden="true" />
                </div>
              {/each}
            </div>
          </section>
        {/each}
      </div>
    {/if}

    {#if archived.data.length > 0}<ArchivedAccounts accounts={archived.data} />{/if}

    <RatesNotice rates={view.rates} />
  </div>

  <Dialog.Root bind:open={() => editing !== null, (open) => !open && (editing = null)}>
    {#if editing}
      <AccountForm
        mode="edit"
        account={editing}
        {currencies}
        onClose={() => (editing = null)}
        onSaved={() => {
          editing = null;
          refreshData();
        }}
      />
    {/if}
  </Dialog.Root>
  {#if options}
    <Dialog.Root bind:open={() => paying !== null, (open) => !open && (paying = null)}>
      {#if paying}
        <TransactionForm
          mode="create"
          {options}
          defaults={{
            type: "CARD_PAYMENT",
            accountId: paying.id,
            amount: paying.balance,
            description: `Pago ${paying.name}`,
          }}
          onClose={() => (paying = null)}
          onSaved={() => (paying = null)}
        />
      {/if}
    </Dialog.Root>
    {#if accounts.data.length > 0}<NewTransactionFab {options} />{/if}
  {/if}
{/if}

<!-- line: raya bajo el título, para que se distinga de la primera cuenta. Las
     tarjetas no la llevan: en escritorio ya tienen la fila de encabezados y en
     el celular son tarjetas con borde -->
{#snippet heading(title: string, total: number, color: string, line = true)}
  <div class="flex items-baseline justify-between gap-3 pb-2 xl:pb-3 {line ? 'border-b border-foreground/25' : ''}">
    <h2 class="text-[17px] font-semibold">{title}</h2>
    <Amount value={total} currency={view!.rates.base} class="text-[15px] font-semibold {color}" />
  </div>
{/snippet}

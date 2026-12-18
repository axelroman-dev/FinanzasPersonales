<script lang="ts">
  import { CreditCard, Pencil, Plus, Wallet } from "@lucide/svelte";
  import type { AccountDTO } from "@finanzas/api/lib/queries/accounts";
  import { formatCurrency } from "@finanzas/client/utils";
  import { ACCOUNT_TYPE_LABEL, ACCOUNT_TYPE_ORDER } from "@finanzas/shared/account-types";
  import { fromSnapshot, ratesInfo } from "@finanzas/shared/converter";
  import AccountDialog from "#lib/components/accounts/AccountDialog.svelte";
  import PageError from "#lib/components/shared/PageError.svelte";
  import PageSkeleton from "#lib/components/shared/PageSkeleton.svelte";
  import RatesNotice from "#lib/components/shared/RatesNotice.svelte";
  import TransactionDialog from "#lib/components/transactions/TransactionDialog.svelte";
  import Badge from "#lib/components/ui/Badge.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import Card from "#lib/components/ui/Card.svelte";
  import Progress from "#lib/components/ui/Progress.svelte";
  import { createAccounts, createMe, createRates, createTransactionFormOptions } from "#lib/queries.ts";

  const me = createMe();
  const accounts = createAccounts();
  const rates = createRates();
  // Solo para el botón «Pagar tarjeta»: la página no lo espera
  const formOptions = createTransactionFormOptions();

  const error = $derived(me.error ?? accounts.error ?? rates.error);

  /**
   * Las cuentas agrupadas por tipo, con sus subtotales en la moneda principal.
   * Se calcula aquí, antes de pintar: la nota del tipo de cambio lee qué
   * monedas no se pudieron convertir al sumar.
   */
  const view = $derived.by(() => {
    if (!accounts.data || !rates.data) return null;
    const converter = fromSnapshot(rates.data);
    const groups = ACCOUNT_TYPE_ORDER.map((type) => {
      const list = accounts.data.filter((a) => a.type === type);
      return {
        type,
        list,
        subtotal: list.reduce((s, a) => s + converter.toBase(a.balance, a.currency), 0),
        totalCreditLimit: list.reduce((s, a) => s + converter.toBase(a.creditLimit ?? 0, a.currency), 0),
      };
    }).filter((g) => g.list.length > 0);
    return { groups, rates: ratesInfo(converter) };
  });

  function usage(acc: AccountDTO) {
    const limit = acc.creditLimit ?? 0;
    const percent = limit > 0 ? (acc.balance / limit) * 100 : 0;
    return { limit, available: limit - acc.balance, percent };
  }
</script>

{#if error}
  <PageError what="las cuentas" {error} />
{:else if !me.data || !accounts.data || !view}
  <PageSkeleton />
{:else}
  {@const currencies = me.data.currencies}
  {@const primary = me.data.primaryCurrency}
  <!-- Para pagar una tarjeta hace falta una cuenta de la que salga el dinero -->
  {@const canPayCards = accounts.data.some((a) => a.type !== "CREDIT")}
  <div class="p-4 sm:p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
    <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl sm:text-3xl font-bold tracking-tight">Cuentas</h1>
        <p class="text-muted-foreground">Gestiona tus cuentas, tarjetas y vales</p>
        <RatesNotice rates={view.rates} />
      </div>
      <AccountDialog mode="create" {currencies}>
        {#snippet trigger(props)}
          <Button {...props}><Plus class="h-4 w-4" />Nueva cuenta</Button>
        {/snippet}
      </AccountDialog>
    </div>

    {#if accounts.data.length === 0}
      <Card class="border-dashed">
        <div class="flex flex-col items-center justify-center p-12 text-center">
          <Wallet class="h-12 w-12 text-muted-foreground mb-4" />
          <h3 class="text-lg font-semibold mb-2">No tienes cuentas aún</h3>
          <p class="text-sm text-muted-foreground mb-4">Empieza creando tu primera cuenta</p>
          <AccountDialog mode="create" {currencies}>
            {#snippet trigger(props)}
              <Button {...props}><Plus class="h-4 w-4" />Crear primera cuenta</Button>
            {/snippet}
          </AccountDialog>
        </div>
      </Card>
    {/if}

    {#each view.groups as group (group.type)}
      <div class="space-y-3">
        <div class="flex items-baseline justify-between border-b pb-2">
          <h2 class="text-lg font-semibold">{ACCOUNT_TYPE_LABEL[group.type]}</h2>
          <div class="text-sm">
            <span class="text-muted-foreground">Subtotal: </span>
            <span class="font-semibold">{formatCurrency(group.subtotal, primary)}</span>
            {#if group.type === "CREDIT" && group.totalCreditLimit > 0}
              <span class="text-muted-foreground">/ {formatCurrency(group.totalCreditLimit, primary)} límite</span>
            {/if}
          </div>
        </div>

        <div class="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {#each group.list as acc (acc.id)}
            {@const { limit, available, percent } = usage(acc)}
            <Card role="group" aria-label={acc.name}>
              <div class="p-5 space-y-3">
                <div class="flex items-start justify-between">
                  <div>
                    <p class="font-medium">{acc.name}</p>
                    <p class="text-xs text-muted-foreground">{acc.currency}</p>
                  </div>
                  <div class="flex items-center gap-1">
                    {#if !acc.includeInBalance}
                      <Badge variant="outline" class="text-xs">No en balance</Badge>
                    {/if}
                    <AccountDialog mode="edit" account={acc} {currencies}>
                      {#snippet trigger(props)}
                        <Button {...props} variant="ghost" size="icon" class="h-8 w-8" aria-label="Editar cuenta">
                          <Pencil class="h-3.5 w-3.5" />
                        </Button>
                      {/snippet}
                    </AccountDialog>
                  </div>
                </div>

                <div>
                  <!-- Tarjeta: rojo solo si se debe algo; en 0 está pagada -->
                  <p class="text-2xl font-bold {acc.type === 'CREDIT' && acc.balance > 0 ? 'text-red-400' : ''}">
                    {formatCurrency(acc.balance, acc.currency)}
                  </p>
                  {#if acc.type === "CREDIT" && limit > 0}
                    <p class="text-xs text-muted-foreground mt-1">Disponible: {formatCurrency(available, acc.currency)}</p>
                  {/if}
                </div>

                {#if acc.type === "CREDIT" && limit > 0}
                  <div class="space-y-1">
                    <Progress
                      value={percent}
                      indicatorClass={percent > 80 ? "bg-red-500" : percent > 50 ? "bg-amber-500" : "bg-primary"}
                    />
                    <div class="flex justify-between text-xs text-muted-foreground">
                      <span>{percent.toFixed(0)}% usado</span>
                      <span>{formatCurrency(limit, acc.currency)}</span>
                    </div>
                  </div>
                {/if}

                {#if acc.type === "CREDIT" && (acc.cutoffDay || acc.paymentDay)}
                  <div class="flex gap-3 pt-2 border-t text-xs">
                    {#if acc.cutoffDay}
                      <div>
                        <p class="text-muted-foreground">Corte</p>
                        <p class="font-medium">día {acc.cutoffDay}</p>
                      </div>
                    {/if}
                    {#if acc.paymentDay}
                      <div>
                        <p class="text-muted-foreground">Pago</p>
                        <p class="font-medium">día {acc.paymentDay}</p>
                      </div>
                    {/if}
                  </div>
                {/if}

                {#if acc.type === "CREDIT" && acc.balance > 0 && canPayCards && formOptions.data}
                  <TransactionDialog
                    mode="create"
                    options={formOptions.data}
                    defaults={{
                      type: "CARD_PAYMENT",
                      accountId: acc.id,
                      amount: acc.balance,
                      description: `Pago ${acc.name}`,
                    }}
                  >
                    {#snippet trigger(props)}
                      <Button {...props} variant="outline" size="sm" class="w-full">
                        <CreditCard class="h-4 w-4" />
                        Pagar tarjeta
                      </Button>
                    {/snippet}
                  </TransactionDialog>
                {/if}
              </div>
            </Card>
          {/each}
        </div>
      </div>
    {/each}
  </div>
{/if}

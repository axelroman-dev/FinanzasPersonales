<script lang="ts">
  import { Pencil, Plus, Receipt } from "@lucide/svelte";
  import { formatCurrency, formatDate, formatShortDate } from "@finanzas/client/utils";
  import PageError from "#lib/components/shared/PageError.svelte";
  import PageSkeleton from "#lib/components/shared/PageSkeleton.svelte";
  import RatesNotice from "#lib/components/shared/RatesNotice.svelte";
  import SubscriptionDialog from "#lib/components/subscriptions/SubscriptionDialog.svelte";
  import Badge from "#lib/components/ui/Badge.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import Card from "#lib/components/ui/Card.svelte";
  import { createAccounts, createCategories, createMe, createSubscriptions } from "#lib/queries.ts";

  /** Página de Suscripciones: lee de la API (ver lib/queries/subscriptions de la API) */
  const me = createMe();
  const subs = createSubscriptions();
  const accounts = createAccounts();
  const categories = createCategories();

  const error = $derived(me.error ?? subs.error ?? accounts.error ?? categories.error);
  // Las suscripciones son gastos: solo categorías de gasto
  const expenseCategories = $derived((categories.data ?? []).filter((c) => c.kind === "EXPENSE"));

  const monthName = new Intl.DateTimeFormat("es-MX", { month: "long" });

  /** "Mensual, día 9" o "Anual, 9 de marzo" */
  function scheduleLabel(sub: { frequency: "MONTHLY" | "YEARLY"; billingDay: number; billingMonth: number | null }) {
    if (sub.frequency === "MONTHLY") return `Mensual, día ${sub.billingDay}`;
    const month = monthName.format(new Date(2000, (sub.billingMonth ?? 1) - 1, 1));
    return `Anual, ${sub.billingDay} de ${month}`;
  }

  /** Fecha del próximo cobro; con año si no es este */
  function nextChargeLabel(nextChargeAt: string) {
    const next = new Date(nextChargeAt);
    return next.getFullYear() === new Date().getFullYear() ? formatShortDate(next) : formatDate(next);
  }
</script>

{#if error}
  <PageError what="las suscripciones" {error} width="max-w-5xl" />
{:else if !me.data || !subs.data || !accounts.data || !categories.data}
  <PageSkeleton width="max-w-5xl" />
{:else}
  {@const currencies = me.data.currencies}
  {@const { subscriptions, summary, realBalance, rates } = subs.data}
  {@const accountList = accounts.data}
  <div class="p-4 sm:p-6 md:p-8 space-y-6 max-w-5xl mx-auto">
    <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl sm:text-3xl font-bold tracking-tight">Suscripciones</h1>
        <p class="text-muted-foreground">Tus cargos recurrentes; se registran solos en su fecha</p>
      </div>
      <SubscriptionDialog mode="create" categories={expenseCategories} {currencies} accounts={accountList}>
        {#snippet trigger(props)}
          <Button {...props}><Plus class="h-4 w-4" />Nueva suscripción</Button>
        {/snippet}
      </SubscriptionDialog>
    </div>

    <Card>
      <div class="p-6 space-y-3">
        <div class="flex justify-between items-baseline">
          <p class="text-sm font-medium text-muted-foreground uppercase tracking-wider">Total mensual activo</p>
          <p class="text-3xl font-bold">{formatCurrency(summary.activeTotal, rates.base)}</p>
        </div>
        <div class="grid grid-cols-2 gap-3 text-sm">
          <div>
            <p class="text-muted-foreground">Pagado este mes</p>
            <p class="font-semibold text-emerald-400 tabular-nums">{formatCurrency(summary.paidTotal, rates.base)}</p>
          </div>
          <div>
            <p class="text-muted-foreground">Pendiente este mes</p>
            <p class="font-semibold text-amber-400 tabular-nums">{formatCurrency(summary.pendingTotal, rates.base)}</p>
          </div>
        </div>
        <div class="pt-3 border-t space-y-1">
          <div class="flex justify-between items-baseline">
            <p class="text-sm text-muted-foreground">Después de pagar las pendientes, tu balance quedaría en:</p>
            <p class="text-xl font-bold {realBalance >= 0 ? 'text-emerald-400' : 'text-red-400'}">
              {formatCurrency(realBalance, rates.base)}
            </p>
          </div>
          <p class="text-xs text-muted-foreground">
            En su fecha de cobro, cada suscripción activa se registra sola como un gasto en su cuenta. Las anuales suman
            al total mensual 1/12 de su monto y solo cuentan como pendientes en su mes.
          </p>
          <RatesNotice {rates} />
        </div>
      </div>
    </Card>

    {#if subscriptions.length === 0}
      <Card class="border-dashed">
        <div class="flex flex-col items-center justify-center p-12 text-center">
          <Receipt class="h-12 w-12 text-muted-foreground mb-4" />
          <h3 class="text-lg font-semibold mb-2">No tienes suscripciones</h3>
          <p class="text-sm text-muted-foreground mb-4">Agrega tus cargos recurrentes para ver el impacto en tu balance</p>
          <SubscriptionDialog mode="create" categories={expenseCategories} {currencies} accounts={accountList}>
            {#snippet trigger(props)}
              <Button {...props}><Plus class="h-4 w-4" />Agregar primera</Button>
            {/snippet}
          </SubscriptionDialog>
        </div>
      </Card>
    {/if}

    <div class="space-y-2">
      {#each subscriptions as sub (sub.id)}
        <Card class={!sub.isActive ? "opacity-60" : ""}>
          <div class="p-4 flex items-center justify-between">
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-2">
                <p class="font-medium truncate">{sub.name}</p>
                {#if !sub.isActive}
                  <Badge variant="secondary" class="text-xs">Inactiva</Badge>
                {:else if sub.monthStatus === "PAID"}
                  <Badge variant="success" class="text-xs">Cobrada este mes</Badge>
                {:else if sub.monthStatus !== null}
                  <Badge variant="warning" class="text-xs">Pendiente</Badge>
                {/if}
              </div>
              <p class="text-xs text-muted-foreground">
                {sub.accountName} • {scheduleLabel(sub)}{sub.nextChargeAt
                  ? ` • Próximo cobro: ${nextChargeLabel(sub.nextChargeAt)}`
                  : ""}{sub.categoryLabel ? ` • ${sub.categoryLabel}` : ""}
              </p>
            </div>
            <div class="flex items-center gap-3">
              <div class="text-right">
                <p class="text-lg font-semibold tabular-nums">
                  {formatCurrency(sub.amount, sub.currency)}<span class="ml-1 text-xs font-normal text-muted-foreground"
                    >{sub.frequency === "YEARLY" ? "/año" : "/mes"}</span
                  >
                </p>
                <!-- Se cobra convertido a la moneda de la cuenta con la tasa del día -->
                {#if sub.currency !== sub.accountCurrency}
                  {#if !sub.accountRate}
                    <p class="text-xs text-amber-400">
                      Sin tipo de cambio {sub.currency}→{sub.accountCurrency}: no se cobrará hasta tenerlo
                    </p>
                  {:else}
                    <p class="text-xs text-muted-foreground tabular-nums">
                      ≈ {formatCurrency(sub.amount * sub.accountRate, sub.accountCurrency)} hoy
                    </p>
                  {/if}
                {/if}
              </div>
              <SubscriptionDialog
                mode="edit"
                categories={expenseCategories}
                {currencies}
                accounts={accountList}
                subscription={{
                  id: sub.id,
                  name: sub.name,
                  amount: sub.amount,
                  currency: sub.currency,
                  billingDay: sub.billingDay,
                  frequency: sub.frequency,
                  billingMonth: sub.billingMonth,
                  categoryId: sub.categoryId,
                  isActive: sub.isActive,
                  accountId: sub.accountId,
                }}
              >
                {#snippet trigger(props)}
                  <Button {...props} variant="ghost" size="icon" class="h-8 w-8" aria-label={`Editar ${sub.name}`}>
                    <Pencil class="h-3.5 w-3.5" />
                  </Button>
                {/snippet}
              </SubscriptionDialog>
            </div>
          </div>
        </Card>
      {/each}
    </div>
  </div>
{/if}

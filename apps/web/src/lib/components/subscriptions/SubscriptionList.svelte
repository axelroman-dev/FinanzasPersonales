<script lang="ts">
  import { DropdownMenu } from "bits-ui";
  import { Check, Clock, Loader2, MoreHorizontal, Pause, Play, SquarePen, Trash2 } from "@lucide/svelte";
  import type { SubscriptionDTO } from "@finanzas/api/lib/queries/subscriptions";
  import { pastChargeThisMonth } from "@finanzas/shared/past-charge";
  import { daysText } from "#lib/components/dashboard/dashboard.ts";
  import Button from "#lib/components/ui/Button.svelte";
  import DropdownMenuContent from "#lib/components/ui/DropdownMenuContent.svelte";
  import DropdownMenuItem from "#lib/components/ui/DropdownMenuItem.svelte";
  import DropdownMenuSeparator from "#lib/components/ui/DropdownMenuSeparator.svelte";
  import { formatMoney } from "#lib/money.ts";
  import { useRefreshData } from "#lib/queries.ts";
  import { chargeThisMonth, removeSubscription, setActive } from "./actions.ts";
  import { chargeDate, daysUntil, FREQUENCY_LABEL, groupSubscriptions, scheduleLabel } from "./subscriptions.ts";

  /**
   * Las suscripciones: una tabla en pantallas anchas y grupos por estado en
   * las demás. Toda la fila abre su formulario.
   */
  let { subscriptions, onEdit }: { subscriptions: SubscriptionDTO[]; onEdit: (sub: SubscriptionDTO) => void } =
    $props();

  const refreshData = useRefreshData();
  let pending = $state<string | null>(null);

  const groups = $derived.by(() => {
    const { pending, paid, other } = groupSubscriptions(subscriptions);
    return [
      { title: "Por cobrar este mes", items: pending },
      { title: "Pagadas", items: paid },
      { title: "Otras", items: other },
    ].filter((g) => g.items.length > 0);
  });

  const paidDay = (sub: SubscriptionDTO) =>
    !sub.paidAt ? "" : daysUntil(sub.paidAt) === 0 ? "hoy" : chargeDate(sub.paidAt);

  /** "22 dic · en 2 días", con los días solo si falta poco */
  function nextCharge(sub: SubscriptionDTO): string {
    if (!sub.nextChargeAt) return "—";
    const days = daysUntil(sub.nextChargeAt);
    return chargeDate(sub.nextChargeAt) + (days >= 0 && days <= 7 ? ` · ${daysText(days)}` : "");
  }

  async function run(sub: SubscriptionDTO, action: () => Promise<boolean>) {
    pending = sub.id;
    const changed = await action();
    pending = null;
    if (changed) refreshData();
  }

  const head = "pb-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-subtle";
  const chip = "inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold";
</script>

<div class="space-y-7 xl:grid xl:grid-cols-[minmax(0,1fr)_auto_auto_minmax(0,auto)_auto_auto_2.5rem] xl:gap-x-6 xl:space-y-0">
  <div aria-hidden="true" class="col-span-full hidden border-b xl:grid xl:grid-cols-subgrid">
    <span class={head}>Servicio</span>
    <span class="{head} text-right">Monto</span>
    <span class={head}>Periodo</span>
    <span class={head}>Cuenta de cobro</span>
    <span class={head}>Estado</span>
    <span class={head}>Próximo cobro</span>
  </div>
  {#each groups as group (group.title)}
    <section class="xl:contents">
      <h2 class="pb-1 text-xs font-semibold uppercase tracking-[0.08em] text-subtle xl:hidden">{group.title}</h2>
      <div class="max-xl:divide-y xl:contents">
        {#each group.items as sub (sub.id)}{@render row(sub)}{/each}
      </div>
    </section>
  {/each}
</div>

{#snippet row(sub: SubscriptionDTO)}
  {@const missed = sub.monthStatus === "PENDING" && sub.accountRate !== null ? pastChargeThisMonth(sub) : null}
  {@const muted = sub.isActive ? "" : "text-muted-foreground"}
  <div
    role="group"
    aria-label={sub.name}
    class="relative flex min-h-[68px] items-center gap-4 py-2.5 hover:bg-secondary/40 xl:col-span-full xl:grid xl:min-h-[61px] xl:grid-cols-subgrid xl:gap-x-6 xl:border-b"
  >
    <button
      type="button"
      onclick={() => onEdit(sub)}
      aria-label="Editar {sub.name}"
      class="absolute inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    ></button>

    <div class="min-w-0 flex-1 space-y-0.5">
      <p class="break-words text-[15px] font-medium {muted}">{sub.name}</p>
      <p class="text-[13px] text-subtle xl:hidden">{@render summary(sub)}</p>
      {#if sub.categoryLabel}<p class="break-words text-[13px] text-subtle max-xl:hidden">{sub.categoryLabel}</p>{/if}
      <!-- Se cobra convertido a la moneda de la cuenta con la tasa del día -->
      {#if sub.accountRate === null}
        <p class="text-[13px] text-warning">
          Sin tipo de cambio {sub.currency}→{sub.accountCurrency}: no se cobrará hasta tenerlo
        </p>
      {/if}
    </div>
    <div class="shrink-0 space-y-0.5 text-right tabular-nums">
      <p class="text-[15px] font-semibold {muted}">{formatMoney(sub.amount, sub.currency)}</p>
      {#if sub.frequency === "YEARLY"}
        <p class="text-[13px] text-subtle">≈ {formatMoney(sub.amount / 12, sub.currency)}/mes</p>
      {/if}
      {#if sub.currency !== sub.accountCurrency && sub.accountRate !== null}
        <p class="text-[13px] text-subtle">≈ {formatMoney(sub.amount * sub.accountRate, sub.accountCurrency)} hoy</p>
      {/if}
    </div>

    <p class="hidden text-[15px] text-muted-foreground xl:block" title={scheduleLabel(sub)}>{FREQUENCY_LABEL[sub.frequency]}</p>
    <p class="hidden min-w-0 break-words text-[15px] text-muted-foreground xl:block">{sub.accountName}</p>
    <div class="hidden xl:block">
      {#if !sub.isActive}
        <span class="{chip} bg-secondary text-muted-foreground"><Pause class="h-3 w-3" aria-hidden="true" />Pausada</span>
      {:else if sub.monthStatus === "PAID"}
        <span class="{chip} border text-success"><Check class="h-3 w-3" aria-hidden="true" />Pagada {paidDay(sub)}</span>
      {:else if sub.monthStatus === "PENDING"}
        <span class="{chip} border text-warning"><Clock class="h-3 w-3" aria-hidden="true" />Pendiente</span>
      {:else}
        <span class="{chip} bg-primary-soft text-primary">Activa</span>
      {/if}
    </div>
    <p class="hidden whitespace-nowrap text-[15px] text-muted-foreground xl:block">{nextCharge(sub)}</p>

    <!-- Encima del botón que cubre la fila -->
    <div class="relative z-10 hidden justify-end xl:flex">
      <DropdownMenu.Root>
        <DropdownMenu.Trigger>
          {#snippet child({ props })}
            <Button
              {...props}
              variant="ghost"
              size="icon"
              class="h-10 w-10 text-muted-foreground"
              disabled={pending !== null}
              aria-label="Opciones de {sub.name}"
            >
              {#if pending === sub.id}<Loader2 class="h-4 w-4 animate-spin" />{:else}<MoreHorizontal class="h-4 w-4" />{/if}
            </Button>
          {/snippet}
        </DropdownMenu.Trigger>
        <DropdownMenuContent align="end" class="w-56">
          {#if missed}
            <DropdownMenuItem onSelect={() => run(sub, () => chargeThisMonth(sub))}>
              <Check class="h-4 w-4" />Ya la pagué el {chargeDate(missed.toISOString())}
            </DropdownMenuItem>
          {/if}
          <DropdownMenuItem onSelect={() => onEdit(sub)}><SquarePen class="h-4 w-4" />Editar</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => run(sub, () => setActive(sub, !sub.isActive))}>
            {#if sub.isActive}<Pause class="h-4 w-4" />Pausar{:else}<Play class="h-4 w-4" />Reactivar{/if}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => run(sub, () => removeSubscription(sub))}
            class="text-destructive data-[highlighted]:text-destructive"
          >
            <Trash2 class="h-4 w-4" />Eliminar
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu.Root>
    </div>
  </div>
{/snippet}

<!-- El renglón bajo el nombre, donde no cabe la tabla -->
{#snippet summary(sub: SubscriptionDTO)}
  {#if !sub.isActive}
    Pausada · {scheduleLabel(sub)} · {sub.accountName}
  {:else if sub.monthStatus === "PAID"}
    <span class="text-success"><Check class="mr-0.5 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />Pagada {paidDay(sub)}</span>
    · próximo {nextCharge(sub)} · {sub.accountName}
  {:else if sub.monthStatus === "PENDING"}
    <span class="text-warning"><Clock class="mr-0.5 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />{nextCharge(sub)}</span>
    · {FREQUENCY_LABEL[sub.frequency]} · {sub.accountName}
  {:else}
    {FREQUENCY_LABEL[sub.frequency]} · {nextCharge(sub)} · {sub.accountName}
  {/if}
{/snippet}

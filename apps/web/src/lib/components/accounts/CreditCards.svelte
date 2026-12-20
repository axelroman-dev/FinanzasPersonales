<script lang="ts">
  import { Clock, Pencil } from "@lucide/svelte";
  import type { AccountDTO } from "@finanzas/api/lib/queries/accounts";
  import { describeCard } from "#lib/components/dashboard/dashboard.ts";
  import Amount from "#lib/components/shared/Amount.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import Progress from "#lib/components/ui/Progress.svelte";
  import { formatMoney } from "#lib/money.ts";
  import { cardDates, creditUsage } from "./accounts.ts";

  /**
   * Las tarjetas de crédito: una tabla en pantallas anchas y fichas en las
   * demás. Toda la tarjeta abre su formulario. Cada una va en su moneda.
   */
  let {
    cards,
    canPay,
    onEdit,
    onPay,
  }: {
    cards: AccountDTO[];
    /** Hay una cuenta de la que pueda salir el dinero */
    canPay: boolean;
    onEdit: (account: AccountDTO) => void;
    onPay: (account: AccountDTO) => void;
  } = $props();

  const head = "pb-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-subtle";
</script>

<div class="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_repeat(3,auto)_6.5rem_repeat(3,auto)] xl:gap-x-6 xl:gap-y-0">
  <div aria-hidden="true" class="col-span-full hidden border-b xl:grid xl:grid-cols-subgrid">
    <span class={head}>Tarjeta</span>
    <span class="{head} text-right">Límite</span>
    <span class="{head} text-right">Usado</span>
    <span class="{head} text-right">Disponible</span>
    <span class={head}>% usado</span>
    <span class={head}>Corte</span>
    <span class={head}>Pago</span>
  </div>
  {#each cards as card (card.id)}
    {@const usage = creditUsage(card)}
    {@const dates = cardDates(card)}
    {@const info = dates && describeCard(dates)}
    {@const limit = card.creditLimit}
    {@const bar = usage !== null && usage > 80 ? "bg-destructive" : "bg-foreground"}
    <div
      role="group"
      aria-label={card.name}
      class="relative rounded-xl border p-4 hover:bg-secondary/40 xl:col-span-full xl:grid xl:min-h-[57px] xl:grid-cols-subgrid xl:items-center xl:rounded-none xl:border-x-0 xl:border-t-0 xl:p-0 xl:last:border-b-0"
    >
      <button
        type="button"
        onclick={() => onEdit(card)}
        aria-label="Editar {card.name}"
        class="absolute inset-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring xl:rounded-none"
      ></button>

      <!-- Ficha -->
      <div class="flex h-full flex-col gap-2.5 xl:hidden">
        <div class="flex items-baseline justify-between gap-3">
          <p class="min-w-0 break-words text-[15px] font-medium">{card.name}</p>
          {#if info}
            <p class="shrink-0 text-xs {info.soon ? 'text-warning' : 'text-subtle'}">
              {#if info.soon}<Clock class="mr-0.5 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />{/if}
              {info.next}
            </p>
          {/if}
        </div>
        <div class="flex flex-wrap items-baseline justify-between gap-x-3">
          <Amount value={card.balance} currency={card.currency} class="text-2xl font-semibold tracking-[-0.02em]" />
          {#if usage !== null}<p class="text-[13px] text-muted-foreground">{usage.toFixed(0)}% usado</p>{/if}
        </div>
        {#if limit && usage !== null}
          <Progress value={usage} indicatorClass={bar} />
          <p class="flex flex-wrap justify-between gap-x-3 text-[13px] tabular-nums text-subtle">
            <span>Disponible {formatMoney(limit - card.balance, card.currency)}</span>
            <span>Límite {formatMoney(limit, card.currency)}</span>
          </p>
        {/if}
        <div class="mt-auto flex min-h-11 items-center justify-between gap-3">
          <p class="text-[13px] text-subtle">
            {[card.cutoffDay && `Corte día ${card.cutoffDay}`, card.paymentDay && `Pago día ${card.paymentDay}`]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {@render pay(card, "h-11")}
        </div>
      </div>

      <!-- Fila de la tabla -->
      <p class="hidden min-w-0 items-center gap-2 text-[15px] font-medium xl:flex">
        <span class="truncate" title={card.name}>{card.name}</span>
        <Pencil class="h-3.5 w-3.5 shrink-0 text-subtle" aria-hidden="true" />
      </p>
      <p class="hidden text-right text-[15px] tabular-nums text-muted-foreground xl:block">
        {limit ? formatMoney(limit, card.currency) : "—"}
      </p>
      <p class="hidden text-right text-[15px] font-semibold xl:block">
        <Amount value={card.balance} currency={card.currency} />
      </p>
      <p class="hidden text-right text-[15px] tabular-nums text-muted-foreground xl:block">
        {limit ? formatMoney(limit - card.balance, card.currency) : "—"}
      </p>
      <div class="hidden items-center gap-2.5 xl:flex">
        {#if usage !== null}
          <Progress value={usage} indicatorClass={bar} />
          <span class="w-9 shrink-0 text-right text-[13px] tabular-nums text-muted-foreground">{usage.toFixed(0)}%</span>
        {/if}
      </div>
      {@render day(card.cutoffDay, (dates?.cutoff?.daysUntil ?? 99) <= 3)}
      <!-- Un pago sin deuda no urge -->
      {@render day(card.paymentDay, card.balance > 0 && (dates?.payment?.daysUntil ?? 99) <= 3)}
      <div class="hidden justify-end xl:flex">{@render pay(card, "h-8 px-3 text-[13px]")}</div>
    </div>
  {/each}
</div>

{#snippet day(value: number | null, soon: boolean)}
  <p class="hidden whitespace-nowrap text-[15px] xl:block {soon ? 'text-warning' : 'text-muted-foreground'}">
    {#if soon}<Clock class="mr-0.5 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />{/if}
    {value ? `Día ${value}` : "—"}
  </p>
{/snippet}

{#snippet pay(card: AccountDTO, size: string)}
  {#if canPay && card.balance > 0}
    <!-- Encima del botón que cubre la tarjeta -->
    <Button variant="outline" onclick={() => onPay(card)} class="relative z-10 shrink-0 bg-background font-medium {size}">
      Pagar tarjeta
    </Button>
  {/if}
{/snippet}

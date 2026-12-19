<script lang="ts">
  import { Clock } from "@lucide/svelte";
  import type { DashboardDTO } from "@finanzas/api/lib/queries/dashboard";
  import Amount from "#lib/components/shared/Amount.svelte";
  import TransactionDialog from "#lib/components/transactions/TransactionDialog.svelte";
  import type { TransactionFormOptions } from "#lib/components/transactions/types.ts";
  import Button from "#lib/components/ui/Button.svelte";
  import { describeCard, groupByCard } from "./dashboard.ts";

  /** Próximo corte y pago de cada tarjeta, con su deuda total */
  let { events, options }: { events: DashboardDTO["events"]; options?: TransactionFormOptions } = $props();

  const cards = $derived(groupByCard(events));
  // Para pagar hace falta una cuenta de la que salga el dinero
  const canPay = $derived(!!options?.accounts.some((a) => a.type !== "CREDIT"));
</script>

{#if cards.length === 0}
  <p class="py-3 text-sm text-muted-foreground">Sin cortes ni pagos próximos</p>
{:else}
  <ul class="divide-y">
    {#each cards as card (card.accountId)}
      {@const info = describeCard(card)}
      <li class="space-y-1 py-3.5">
        <div class="flex justify-between gap-3 text-[15px]">
          <span class="min-w-0 truncate font-medium">{card.name}</span>
          <Amount value={card.balance} currency={card.currency} class="shrink-0 font-semibold" />
        </div>
        <div class="flex items-center justify-between gap-3 text-[13px] text-subtle">
          <p>
            <span class={info.soon ? "text-warning" : ""}>
              {#if info.soon}<Clock class="mr-0.5 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />{/if}
              {info.next}
            </span>
            {#if info.other}<span class="block">{info.other}</span>{/if}
          </p>
          {#if options && canPay && info.paymentNext && card.balance > 0}
            <TransactionDialog
              mode="create"
              {options}
              defaults={{
                type: "CARD_PAYMENT",
                accountId: card.accountId,
                amount: card.balance,
                description: `Pago ${card.name}`,
              }}
            >
              {#snippet trigger(props)}
                <Button {...props} variant="outline" size="sm" class="shrink-0 px-2.5 text-[13px] font-medium text-foreground">Pagar tarjeta</Button>
              {/snippet}
            </TransactionDialog>
          {/if}
        </div>
      </li>
    {/each}
  </ul>
{/if}

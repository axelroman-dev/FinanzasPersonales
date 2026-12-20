<script lang="ts">
  import type { DashboardDTO } from "@finanzas/api/lib/queries/dashboard";
  import { ACCOUNT_TYPE_LABEL } from "@finanzas/shared/account-types";
  import Amount from "#lib/components/shared/Amount.svelte";

  /** Subtotal de cada tipo de cuenta; en el celular, solo nombre y monto */
  let { balance, currency }: { balance: DashboardDTO["balance"]; currency: string } = $props();

  const total = $derived(balance.accountTypes.reduce((s, t) => s + Math.abs(t.subtotal), 0));

  function note(type: string): string | null {
    if (type === "VOUCHER") return "No cuentan en el balance";
    if (type === "CREDIT" && balance.creditUsagePercent > 0) {
      return `${balance.creditUsagePercent.toFixed(0)}% del límite usado`;
    }
    return null;
  }
  const head = "pb-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-subtle";
</script>

<table class="w-full text-[15px] [&_td]:pl-0 [&_th]:pl-0 [&_tr>:last-child]:pr-0">
  <thead class="sr-only border-b sm:not-sr-only sm:table-header-group">
    <tr>
      <th scope="col" class="{head} w-[34%] text-left">Tipo</th>
      <th scope="col" class="{head} hidden w-[16%] text-left sm:table-cell">Cuentas</th>
      <th scope="col" class="{head} hidden text-left sm:table-cell">Peso</th>
      <th scope="col" class="{head} text-right sm:w-[20%]">Subtotal</th>
    </tr>
  </thead>
  <tbody class="divide-y">
    {#each balance.accountTypes as t (t.type)}
      {@const debt = t.type === "CREDIT"}
      {@const extra = note(t.type)}
      <tr>
        <th scope="row" class="py-3 pr-3 text-left font-medium">
          {debt ? "Tarjetas de crédito" : ACCOUNT_TYPE_LABEL[t.type]}
          {#if extra}<span class="block text-[13px] font-normal text-subtle">{extra}</span>{/if}
        </th>
        <td class="hidden py-3 pr-3 text-subtle sm:table-cell">
          {t.count}{#if t.archived > 0}{" "}· {t.archived} {t.archived === 1 ? "archivada" : "archivadas"}{/if}{#if t.currencies.length > 0}{" "}· incl. {t.currencies.join(", ")}{/if}
        </td>
        <td class="hidden py-3 pr-6 sm:table-cell">
          <div class="h-1 overflow-hidden rounded-full bg-secondary">
            <div
              class="h-full rounded-full {debt ? 'bg-destructive' : 'bg-muted-foreground'}"
              style:width="{total > 0 ? (Math.abs(t.subtotal) / total) * 100 : 0}%"
            ></div>
          </div>
        </td>
        <td class="py-3 text-right">
          <Amount
            value={debt ? -t.subtotal : t.subtotal}
            {currency}
            class="font-semibold {debt && t.subtotal > 0 ? 'text-destructive' : ''}"
          />
        </td>
      </tr>
    {/each}
  </tbody>
</table>

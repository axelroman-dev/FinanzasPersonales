<script lang="ts">
  import { Dialog } from "bits-ui";
  import { apiFetch } from "@finanzas/client/api/client";
  import { formatCurrency, formatTime } from "@finanzas/client/utils";
  import { alert, confirm } from "#lib/confirm.svelte.ts";
  import { formatMoney } from "#lib/money.ts";
  import { useRefreshData } from "#lib/queries.ts";
  import OriginalAmount from "./OriginalAmount.svelte";
  import TransactionForm from "./TransactionForm.svelte";
  import TxIcon from "./TxIcon.svelte";
  import TxTags from "./TxTags.svelte";
  import { categoryText, dayLabel, dayNet, groupByDay, txVisuals, type Tx } from "./tx.ts";
  import type { EditableTransaction, TransactionFormOptions } from "./types.ts";

  /**
   * Los movimientos por día. Toda la fila es un botón:
   * - Movimiento normal: editar (el formulario también permite eliminar)
   * - MSI: solo eliminar; editarlo implicaría recalcular las mensualidades
   * - Ajuste o balance inicial: sin acciones, los genera la cuenta
   */
  let { transactions, formOptions }: { transactions: Tx[]; formOptions: TransactionFormOptions } = $props();

  const days = $derived(groupByDay(transactions));
  const refreshData = useRefreshData();
  let editing = $state<EditableTransaction | null>(null);

  function edit(tx: Tx) {
    editing = {
      id: tx.id,
      type: tx.type,
      amount: tx.amount,
      date: tx.date,
      description: tx.description,
      categoryId: tx.categoryId,
      accountId: tx.accountId,
      transferAccountId: tx.transferAccountId,
      isMsi: tx.isMsi,
      msiInstallments: tx.msiInstallments,
      original: tx.original,
    };
  }

  async function deleteMsi(tx: Tx) {
    const ok = await confirm({
      title: tx.msiParentId ? "¿Eliminar esta mensualidad?" : "¿Eliminar la compra a MSI?",
      description: tx.msiParentId
        ? `Las mensualidades no se editan. Se eliminará "${tx.description}" y bajará la deuda de la tarjeta. Esta acción no se puede deshacer.`
        : `Las compras a MSI no se editan: para corregirla, elimínala y créala de nuevo. Se eliminarán "${tx.description}" y todas sus mensualidades. Esta acción no se puede deshacer.`,
      confirmLabel: "Eliminar",
      destructive: true,
    });
    if (!ok) return;
    const res = await apiFetch(`/api/transactions/${tx.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      alert({ title: "No se pudo eliminar", description: data.error || "Error al eliminar" });
      return;
    }
    refreshData();
  }
</script>

<div class="-mx-5 lg:mx-0 lg:space-y-8">
  {#each days as day (day.key)}
    <section aria-label={dayLabel(day.date)}>
      <div class="flex min-h-9 items-center justify-between gap-3 bg-card px-5 text-[13px] font-semibold text-muted-foreground lg:min-h-0 lg:border-b lg:bg-transparent lg:px-0 lg:pb-2">
        <h2 class="lg:uppercase lg:tracking-[0.06em]">{dayLabel(day.date)}</h2>
        <p class="flex flex-wrap justify-end gap-x-3 tabular-nums lg:text-sm">
          {#each dayNet(day.items) as { currency, net } (currency)}
            <span class={net > 0 ? "text-success" : ""}>{formatMoney(net, currency, "always")}</span>
          {/each}
        </p>
      </div>
      <ul class="lg:divide-y">
        {#each day.items as tx (tx.id)}
          {@const { color, sign } = txVisuals(tx)}
          {@const category = categoryText(tx)}
          <li
            class="relative flex min-h-16 items-center gap-3 px-5 py-2.5 lg:grid lg:min-h-[57px] lg:grid-cols-[minmax(0,2.4fr)_minmax(0,1.3fr)_minmax(0,1.4fr)_3rem_8.5rem] lg:gap-4 lg:px-0 {tx.isAdjustment
              ? ''
              : 'hover:bg-secondary/40'}"
          >
            {#if !tx.isAdjustment}
              <button
                type="button"
                onclick={() => (tx.isMsi ? deleteMsi(tx) : edit(tx))}
                aria-label="{tx.isMsi ? 'Eliminar' : 'Editar'} {tx.description}"
                class="absolute inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              ></button>
            {/if}
            <div class="flex min-w-0 flex-1 items-center gap-3 lg:gap-3.5">
              <TxIcon {tx} />
              <div class="min-w-0 xl:flex xl:items-center xl:gap-2.5">
                <p class="break-words text-[15px] font-medium lg:truncate" title={tx.description}>{tx.description}</p>
                <p class="break-words text-[13px] text-subtle lg:hidden">
                  {category.split(" › ").at(-1)} · {tx.accountName}{tx.transferAccountName ? ` → ${tx.transferAccountName}` : ""}
                  · {formatTime(tx.date)}
                </p>
                <TxTags {tx} class="mt-1 xl:mt-0 xl:shrink-0" />
              </div>
            </div>
            <p class="hidden truncate text-sm text-muted-foreground lg:block" title={category}>{category}</p>
            <p class="hidden break-words text-sm text-muted-foreground lg:block">
              {tx.accountName}{tx.transferAccountName ? ` → ${tx.transferAccountName}` : ""}
            </p>
            <p class="hidden text-[13px] tabular-nums text-subtle lg:block">{formatTime(tx.date)}</p>
            <p class="shrink-0 text-right text-[15px] font-semibold tabular-nums {color}">
              {sign}{formatCurrency(tx.amount, tx.currency)}
              <OriginalAmount {tx} />
            </p>
          </li>
        {/each}
      </ul>
    </section>
  {/each}
</div>

<Dialog.Root bind:open={() => editing !== null, (open) => !open && (editing = null)}>
  {#if editing}
    <TransactionForm
      mode="edit"
      options={formOptions}
      transaction={editing}
      onClose={() => (editing = null)}
      onSaved={() => (editing = null)}
    />
  {/if}
</Dialog.Root>

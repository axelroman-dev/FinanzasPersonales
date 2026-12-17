<script lang="ts">
  import { Loader2, Pencil, Trash2 } from "@lucide/svelte";
  import { apiFetch } from "@finanzas/client/api/client";
  import Button from "#lib/components/ui/Button.svelte";
  import { alert, confirm } from "#lib/confirm.svelte.ts";
  import { useRefreshData } from "#lib/queries.ts";
  import TransactionDialog from "./TransactionDialog.svelte";
  import type { Tx } from "./tx.ts";
  import type { EditableTransaction, TransactionFormOptions } from "./types.ts";

  /**
   * - Movimiento normal: editar (el formulario también permite eliminar)
   * - MSI: solo eliminar; editarlo implicaría recalcular las mensualidades
   * - Ajuste o balance inicial: sin acciones, los genera la cuenta
   */
  let { tx, formOptions }: { tx: Tx; formOptions: TransactionFormOptions } = $props();

  const refreshData = useRefreshData();
  let pending = $state(false);

  const transaction = $derived<EditableTransaction>({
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
  });

  async function deleteMsi() {
    const isParent = !tx.msiParentId;
    const ok = await confirm({
      title: isParent ? "¿Eliminar la compra a MSI?" : "¿Eliminar esta mensualidad?",
      description: isParent
        ? `Se eliminarán "${tx.description}" y todas sus mensualidades. Esta acción no se puede deshacer.`
        : `Se eliminará esta mensualidad de "${tx.description}". Esta acción no se puede deshacer.`,
      confirmLabel: "Eliminar",
      destructive: true,
    });
    if (!ok) return;
    pending = true;
    const res = await apiFetch(`/api/transactions/${tx.id}`, { method: "DELETE" });
    pending = false;
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      alert({ title: "No se pudo eliminar", description: data.error || "Error al eliminar" });
      return;
    }
    refreshData();
  }
</script>

{#if tx.isAdjustment}
  <!-- Sin acciones -->
{:else if tx.isMsi}
  <Button
    variant="ghost"
    size="icon"
    class="h-8 w-8 text-muted-foreground hover:text-destructive"
    onclick={deleteMsi}
    disabled={pending}
    aria-label={`Eliminar ${tx.description}`}
    title="Las compras a MSI no se editan; elimínala y créala de nuevo"
  >
    {#if pending}<Loader2 class="h-3.5 w-3.5 animate-spin" />{:else}<Trash2 class="h-3.5 w-3.5" />{/if}
  </Button>
{:else}
  <TransactionDialog mode="edit" options={formOptions} {transaction}>
    {#snippet trigger(props)}
      <Button {...props} variant="ghost" size="icon" class="h-8 w-8" aria-label={`Editar ${tx.description}`}>
        <Pencil class="h-3.5 w-3.5" />
      </Button>
    {/snippet}
  </TransactionDialog>
{/if}

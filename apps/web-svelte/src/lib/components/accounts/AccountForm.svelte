<script lang="ts">
  import { Dialog } from "bits-ui";
  import { Loader2, Trash2 } from "@lucide/svelte";
  import type { AccountDTO } from "@finanzas/api/lib/queries/accounts";
  import { apiFetch } from "@finanzas/client/api/client";
  import { currencyLabel } from "@finanzas/shared/currencies";
  import Button from "#lib/components/ui/Button.svelte";
  import Checkbox from "#lib/components/ui/Checkbox.svelte";
  import DialogContent from "#lib/components/ui/DialogContent.svelte";
  import Input from "#lib/components/ui/Input.svelte";
  import Label from "#lib/components/ui/Label.svelte";
  import Select from "#lib/components/ui/Select.svelte";
  import { confirm } from "#lib/confirm.svelte.ts";

  type AccountType = AccountDTO["type"];

  /**
   * Formulario de una cuenta, dentro de su diálogo. Se monta cada vez que el
   * diálogo se abre: empieza limpio al crear y con los datos actuales al editar.
   */
  let {
    mode,
    account,
    currencies,
    onClose,
    onSaved,
  }: {
    mode: "create" | "edit";
    account?: AccountDTO;
    /** Monedas del usuario (la principal primero, ver Mi perfil) */
    currencies: string[];
    onClose: () => void;
    onSaved: () => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  const initial = account;
  let pending = $state(false);
  let error = $state<string | null>(null);

  let name = $state(initial?.name ?? "");
  let type = $state<AccountType>(initial?.type ?? "DEBIT");
  let balance = $state<number | null>(initial?.balance ?? 0);
  // svelte-ignore state_referenced_locally
  let currency = $state(initial?.currency ?? currencies[0]);
  let includeInBalance = $state(initial?.includeInBalance ?? true);
  let creditLimit = $state<number | null>(initial?.creditLimit ?? null);
  let cutoffDay = $state<number | null>(initial?.cutoffDay ?? null);
  let paymentDay = $state<number | null>(initial?.paymentDay ?? null);

  const currencyOptions = $derived(
    (initial && !currencies.includes(initial.currency) ? [...currencies, initial.currency] : currencies).map(
      (c) => ({ value: c, label: currencyLabel(c) })
    )
  );
  const typeOptions = [
    { value: "DEBIT", label: "Débito" },
    { value: "CREDIT", label: "Crédito" },
    { value: "SAVINGS", label: "Ahorro" },
    { value: "VOUCHER", label: "Vale de despensa" },
  ];
  const isVoucher = $derived(type === "VOUCHER");

  async function onsubmit(e: SubmitEvent) {
    e.preventDefault();
    error = null;
    pending = true;
    try {
      const credit = type === "CREDIT";
      const body = {
        name,
        type,
        balance: Number(balance) || 0,
        currency,
        includeInBalance,
        creditLimit: credit ? Number(creditLimit) || null : null,
        cutoffDay: credit ? Number(cutoffDay) || null : null,
        paymentDay: credit ? Number(paymentDay) || null : null,
      };
      const res = await apiFetch(mode === "create" ? "/api/accounts" : `/api/accounts/${initial!.id}`, {
        method: mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        error = data.error || "Error al guardar";
        return;
      }
      onSaved();
    } catch {
      error = "Error al guardar";
    } finally {
      pending = false;
    }
  }

  let usageLines = $state<string[]>([]);

  async function onDelete() {
    if (!initial) return;
    // Cuánto se perdería, para avisarlo antes de confirmar
    const check = await apiFetch(`/api/accounts/${initial.id}?check=true`, { method: "DELETE" });
    if (!check.ok) {
      error = "Error al eliminar";
      return;
    }
    const usage = await check.json();
    usageLines = [
      usage.ownTxCount > 0 && `Se borrarán sus ${usage.ownTxCount} movimiento(s).`,
      usage.transferCount > 0 &&
        `Sus ${usage.transferCount} transferencia(s) con otras cuentas se conservan en esas cuentas como ingreso o gasto (sus saldos no cambian).`,
      usage.subCount > 0 && `Se borrarán sus ${usage.subCount} suscripción(es).`,
    ].filter((l): l is string => !!l);

    // Siempre se confirma escribiendo el nombre: no debe bastar un clic
    const ok = await confirm({
      title: `¿Eliminar la cuenta "${initial.name}"?`,
      description: deleteDetails,
      confirmLabel: "Eliminar cuenta",
      destructive: true,
      confirmText: initial.name,
    });
    if (!ok) return;

    pending = true;
    // force: el usuario ya confirmó lo que se borra
    const res = await apiFetch(`/api/accounts/${initial.id}?force=true`, { method: "DELETE" });
    pending = false;
    if (res.ok) onSaved();
    else error = "Error al eliminar";
  }
</script>

{#snippet deleteDetails()}
  {#if usageLines.length > 0}
    <ul class="list-disc space-y-1 pl-4">
      {#each usageLines as line (line)}<li>{line}</li>{/each}
    </ul>
  {/if}
  <p>Esta acción no se puede deshacer.</p>
{/snippet}

<DialogContent>
  <div class="flex flex-col space-y-1.5 text-center sm:text-left">
    <Dialog.Title class="text-lg font-semibold leading-none tracking-tight">
      {mode === "create" ? "Nueva cuenta" : "Editar cuenta"}
    </Dialog.Title>
    <Dialog.Description class="sr-only">
      {mode === "create" ? "Datos de la cuenta nueva" : "Datos de la cuenta"}
    </Dialog.Description>
  </div>

  <form {onsubmit} class="space-y-4">
    <div class="space-y-2">
      <Label for="name">Nombre</Label>
      <Input id="name" bind:value={name} placeholder="Ej. BBVA Débito" required />
    </div>

    <div class="grid grid-cols-2 gap-3">
      <div class="space-y-2">
        <Label>Tipo</Label>
        <Select bind:value={type as string} options={typeOptions} aria-label="Tipo" />
      </div>
      <div class="space-y-2">
        <Label for="currency">Moneda</Label>
        <Select id="currency" bind:value={currency} options={currencyOptions} disabled={initial?.currencyLocked} />
        {#if initial?.currencyLocked}
          <p class="text-xs text-muted-foreground">
            Tiene transferencias con otras cuentas: la moneda no se puede cambiar
          </p>
        {/if}
      </div>
    </div>

    <div class="space-y-2">
      <Label for="balance">{type === "CREDIT" ? "Deuda actual" : "Balance"}</Label>
      <Input id="balance" type="number" step="0.01" bind:value={balance} required />
      <p class="text-xs text-muted-foreground">
        {mode === "create"
          ? "Se registrará como movimiento de «Balance inicial»."
          : "Si lo cambias, la diferencia se registrará como «Ajuste de cuenta»."}
      </p>
    </div>

    {#if type === "CREDIT"}
      <div class="space-y-2">
        <Label for="creditLimit">Límite de crédito</Label>
        <Input id="creditLimit" type="number" step="0.01" min="0" bind:value={creditLimit} placeholder="0.00" />
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div class="space-y-2">
          <Label for="cutoffDay">Día de corte</Label>
          <Input id="cutoffDay" type="number" min={1} max={31} bind:value={cutoffDay} placeholder="15" />
        </div>
        <div class="space-y-2">
          <Label for="paymentDay">Día de pago</Label>
          <Input id="paymentDay" type="number" min={1} max={31} bind:value={paymentDay} placeholder="5" />
        </div>
      </div>
    {/if}

    <div class="flex items-center space-x-2">
      <Checkbox id="includeInBalance" bind:checked={includeInBalance} disabled={isVoucher} />
      <Label for="includeInBalance" class="text-sm cursor-pointer">
        Incluir en el balance
        {#if isVoucher}<span class="text-muted-foreground ml-1">(los vales no cuentan)</span>{/if}
      </Label>
    </div>

    {#if error}
      <div class="rounded-md bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">{error}</div>
    {/if}

    <div
      data-dialog-actions=""
      class="sticky bottom-0 z-10 -mx-6 flex flex-col-reverse gap-3 border-t bg-background px-6 py-4 sm:flex-row sm:items-center justify-between [&>*:empty]:hidden [&>*]:w-full sm:[&>*]:w-auto"
    >
      {#if mode === "edit"}
        <Button
          variant="ghost"
          size="sm"
          onclick={onDelete}
          disabled={pending}
          class="text-destructive hover:text-destructive"
        >
          <Trash2 class="h-4 w-4" />
          Eliminar
        </Button>
      {/if}
      <div class="flex flex-col-reverse gap-3 sm:ml-auto sm:flex-row [&>*]:w-full sm:[&>*]:w-auto">
        <Button variant="outline" onclick={onClose}>Cancelar</Button>
        <Button type="submit" disabled={pending}>
          {#if pending}<Loader2 class="h-4 w-4 animate-spin" />{/if}
          {mode === "create" ? "Crear" : "Guardar"}
        </Button>
      </div>
    </div>
  </form>
</DialogContent>

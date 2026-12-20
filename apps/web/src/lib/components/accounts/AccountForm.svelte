<script lang="ts">
  import { Dialog } from "bits-ui";
  import { Archive, Loader2 } from "@lucide/svelte";
  import type { AccountDTO } from "@finanzas/api/lib/queries/accounts";
  import { apiFetch } from "@finanzas/client/api/client";
  import { ACCOUNT_TYPE_LABEL, ACCOUNT_TYPE_ORDER, type AccountType } from "@finanzas/shared/account-types";
  import { currencyLabel } from "@finanzas/shared/currencies";
  import Button from "#lib/components/ui/Button.svelte";
  import DialogContent from "#lib/components/ui/DialogContent.svelte";
  import Input from "#lib/components/ui/Input.svelte";
  import Label from "#lib/components/ui/Label.svelte";
  import Select from "#lib/components/ui/Select.svelte";
  import Switch from "#lib/components/ui/Switch.svelte";
  import { confirm } from "#lib/confirm.svelte.ts";
  import { formatMoney } from "#lib/money.ts";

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
  const typeOptions = ACCOUNT_TYPE_ORDER.map((value) => ({ value, label: ACCOUNT_TYPE_LABEL[value] }));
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
        includeInBalance: includeInBalance && !isVoucher,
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

  async function onArchive() {
    if (!initial) return;
    const amount = formatMoney(initial.balance, initial.currency);
    const counts = initial.balance !== 0 && (initial.type === "CREDIT" || initial.includeInBalance);
    const ok = await confirm({
      title: `¿Archivar la cuenta "${initial.name}"?`,
      description: [
        "Ya no aparecerá en tus cuentas ni al registrar movimientos. Los que tiene se conservan.",
        counts &&
          (initial.type === "CREDIT"
            ? `Su deuda de ${amount} se sigue restando de tu balance real.`
            : `Su saldo de ${amount} sigue contando en tu balance real.`),
        "Puedes reactivarla cuando quieras.",
      ]
        .filter(Boolean)
        .join(" "),
      confirmLabel: "Archivar",
    });
    if (!ok) return;

    error = null;
    pending = true;
    try {
      const res = await apiFetch(`/api/accounts/${initial.id}`, { method: "DELETE" });
      if (res.ok) return onSaved();
      const data = await res.json().catch(() => ({}));
      error = data.error || "Error al archivar";
    } catch {
      error = "Error al archivar";
    } finally {
      pending = false;
    }
  }
</script>

<DialogContent sheet>
  <div class="flex flex-col space-y-1.5 text-center sm:text-left">
    <Dialog.Title class="text-lg font-semibold leading-none tracking-tight">
      {mode === "create" ? "Nueva cuenta" : "Editar cuenta"}
    </Dialog.Title>
    <Dialog.Description class="sr-only">
      {mode === "create" ? "Datos de la cuenta nueva" : "Datos de la cuenta"}
    </Dialog.Description>
  </div>

  <form {onsubmit} class="flex min-w-0 flex-col gap-4">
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

    <!-- La deuda de una tarjeta siempre se resta -->
    {#if type !== "CREDIT"}
      <div class="flex min-h-14 items-center justify-between gap-3 rounded-lg border px-4 py-3">
        <Label for="includeInBalance" class="cursor-pointer text-[15px] font-normal">
          Incluir en el balance
          {#if isVoucher}<span class="mt-0.5 block text-[13px] text-subtle">Los vales no cuentan</span>{/if}
        </Label>
        <Switch
          id="includeInBalance"
          bind:checked={() => includeInBalance && !isVoucher, (v) => (includeInBalance = v)}
          disabled={isVoucher}
        />
      </div>
    {/if}

    {#if error}
      <div class="rounded-md bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">{error}</div>
    {/if}

    <div
      data-dialog-actions=""
      class="sticky bottom-0 z-10 -mx-6 mt-auto flex max-sm:-mx-5 max-sm:px-5 flex-col-reverse gap-3 border-t bg-background px-6 py-4 max-sm:pb-[calc(1rem_+_var(--safe-bottom))] sm:flex-row sm:items-center justify-between [&>*:empty]:hidden [&>*]:w-full sm:[&>*]:w-auto"
    >
      {#if mode === "edit"}
        <Button
          variant="ghost"
          size="sm"
          onclick={onArchive}
          disabled={pending}
          class="text-muted-foreground"
        >
          <Archive class="h-4 w-4" />
          Archivar
        </Button>
      {/if}
      <div class="flex gap-3 sm:ml-auto">
        <Button variant="outline" onclick={onClose}>Cancelar</Button>
        <Button type="submit" disabled={pending} class="flex-1 sm:flex-none">
          {#if pending}<Loader2 class="h-4 w-4 animate-spin" />{/if}
          {mode === "create" ? "Crear cuenta" : "Guardar"}
        </Button>
      </div>
    </div>
  </form>
</DialogContent>

<script lang="ts">
  import { Dialog } from "bits-ui";
  import { Loader2, Trash2 } from "@lucide/svelte";
  import type { SubscriptionDTO } from "@finanzas/api/lib/queries/subscriptions";
  import { apiFetch } from "@finanzas/client/api/client";
  import { pastChargeThisMonth } from "@finanzas/shared/past-charge";
  import AccountSelect, { type AccountOption } from "#lib/components/shared/AccountSelect.svelte";
  import CategorySelect, { type CategoryOption } from "#lib/components/shared/CategorySelect.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import DialogContent from "#lib/components/ui/DialogContent.svelte";
  import Input from "#lib/components/ui/Input.svelte";
  import Label from "#lib/components/ui/Label.svelte";
  import Select from "#lib/components/ui/Select.svelte";
  import Switch from "#lib/components/ui/Switch.svelte";
  import { useRefreshData } from "#lib/queries.ts";
  import { removeSubscription } from "./actions.ts";
  import { chargeDate } from "./subscriptions.ts";

  type Frequency = SubscriptionDTO["frequency"];

  /** Formulario de una suscripción; se monta cada vez que se abre el diálogo */
  let {
    accounts,
    categories,
    currencies,
    subscription,
    onClose,
  }: {
    accounts: AccountOption[];
    categories: CategoryOption[];
    /** Monedas del usuario (la principal primero) */
    currencies: string[];
    /** La que se edita; sin ella se crea una */
    subscription?: SubscriptionDTO;
    onClose: () => void;
  } = $props();

  // Los datos no cambian mientras el formulario está abierto
  // svelte-ignore state_referenced_locally
  const sub = subscription;
  const mode = sub ? "edit" : "create";
  // svelte-ignore state_referenced_locally
  const accountList = accounts;

  const MONTHS = Array.from({ length: 12 }, (_, i) =>
    new Intl.DateTimeFormat("es-MX", { month: "long" }).format(new Date(2000, i, 1))
  );

  const refreshData = useRefreshData();
  let pending = $state(false);
  let error = $state<string | null>(null);
  let name = $state(sub?.name ?? "");
  let amount = $state<number | null>(sub?.amount ?? null);
  let billingDay = $state<number | null>(sub?.billingDay ?? 1);
  let frequency = $state<Frequency>(sub?.frequency ?? "MONTHLY");
  // Mes de cobro de las anuales (1-12); por defecto el actual
  let billingMonth = $state(sub?.billingMonth ?? new Date().getMonth() + 1);
  let categoryId = $state(sub?.categoryId ?? "");
  let isActive = $state(sub?.isActive ?? true);
  // Si el cobro de este mes ya pasó y no está registrado, se puede registrar
  const pastCharge = $derived(
    isActive && sub?.monthStatus !== "PAID" && billingDay
      ? pastChargeThisMonth({ frequency, billingDay, billingMonth })
      : null
  );
  let alreadyPaid = $state(false);
  // Igual que en movimientos: con una sola cuenta se elige sola; con varias
  // hay que seleccionarla
  let accountId = $state(sub?.accountId ?? (accountList.length === 1 ? accountList[0].id : ""));
  const accountCurrency = $derived(accounts.find((a) => a.id === accountId)?.currency);
  // Moneda del monto: la de la cuenta hasta que se elija otra (p. ej. 20 USD
  // cobrados a una tarjeta en pesos)
  // svelte-ignore state_referenced_locally
  let currency = $state(sub?.currency ?? accountList.find((a) => a.id === accountId)?.currency ?? currencies[0]);
  let currencyTouched = mode === "edit";
  const currencyOptions = $derived(
    [...new Set([...currencies, currency, ...(accountCurrency ? [accountCurrency] : [])])].map((c) => ({
      value: c,
      label: c,
    }))
  );

  function changeAccount(id: string) {
    accountId = id;
    const next = accounts.find((a) => a.id === id)?.currency;
    if (next && !currencyTouched) currency = next;
  }

  async function onsubmit(e: SubmitEvent) {
    e.preventDefault();
    error = null;
    if (!accountId) {
      error = "Selecciona la cuenta donde se cobra";
      return;
    }
    pending = true;
    try {
      const body = {
        name,
        amount: Number(amount),
        currency,
        billingDay: Number(billingDay),
        frequency,
        billingMonth: frequency === "YEARLY" ? billingMonth : null,
        categoryId: categoryId || null,
        isActive,
        accountId,
        chargeThisMonth: alreadyPaid && pastCharge !== null,
      };
      const res = await apiFetch(mode === "create" ? "/api/subscriptions" : `/api/subscriptions/${sub!.id}`, {
        method: mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = await res.json();
        error = data.error || "Error al guardar";
        return;
      }
      onClose();
      refreshData();
    } catch {
      error = "Error al guardar";
    } finally {
      pending = false;
    }
  }

  async function onDelete() {
    if (!sub) return;
    pending = true;
    const removed = await removeSubscription(sub);
    pending = false;
    if (!removed) return;
    onClose();
    refreshData();
  }
</script>

<DialogContent sheet>
  <div class="flex flex-col space-y-1.5 text-center sm:text-left">
    <Dialog.Title class="text-lg font-semibold leading-none tracking-tight">
      {mode === "create" ? "Nueva suscripción" : "Editar suscripción"}
    </Dialog.Title>
    <Dialog.Description class="sr-only">Datos de la suscripción</Dialog.Description>
  </div>

  <form {onsubmit} class="flex min-w-0 flex-col gap-4">
    <div class="space-y-2">
      <Label for="name">Nombre</Label>
      <Input id="name" bind:value={name} placeholder="Ej. Netflix" required />
    </div>

    <div class="grid grid-cols-2 gap-3">
      <div class="space-y-2">
        <Label>Frecuencia</Label>
        <Select
          value={frequency}
          onValueChange={(v) => (frequency = v as Frequency)}
          options={[
            { value: "MONTHLY", label: "Mensual" },
            { value: "YEARLY", label: "Anual" },
          ]}
          aria-label="Frecuencia"
        />
      </div>
      <div class="space-y-2">
        <Label for="amount">{frequency === "YEARLY" ? "Monto anual" : "Monto mensual"}</Label>
        <div class="flex gap-2">
          <Input id="amount" type="number" inputmode="decimal" step="0.01" min="0.01" bind:value={amount} required />
          <Select
            value={currency}
            onValueChange={(v) => {
              currency = v;
              currencyTouched = true;
            }}
            options={currencyOptions}
            class="w-24 shrink-0"
            aria-label="Moneda del monto"
          />
        </div>
      </div>
    </div>

    <div class="grid grid-cols-2 gap-3">
      {#if frequency === "YEARLY"}
        <div class="space-y-2">
          <Label>Mes de cobro</Label>
          <Select
            value={String(billingMonth)}
            onValueChange={(v) => (billingMonth = Number(v))}
            options={MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))}
            class="capitalize"
            itemClass="capitalize"
            aria-label="Mes de cobro"
          />
        </div>
      {/if}
      <div class="space-y-2">
        <Label for="billingDay">Día de cobro</Label>
        <Input id="billingDay" type="number" min={1} max={31} bind:value={billingDay} required />
      </div>
    </div>

    <p class="-mt-1 text-xs text-muted-foreground">
      Se registra sola como gasto {frequency === "YEARLY" ? "cada año" : "cada mes"} en esa fecha. Si el mes no tiene
      ese día, se cobra el último.
    </p>

    {#if pastCharge}
      <div class="flex min-h-14 items-center justify-between gap-3 rounded-lg border px-4 py-3">
        <Label for="alreadyPaid" class="cursor-pointer text-[15px] font-normal">
          Ya la pagué el {chargeDate(pastCharge.toISOString())}
          <span class="mt-0.5 block text-[13px] text-subtle">Registra ese gasto con su fecha y ajusta el saldo de la cuenta</span>
        </Label>
        <Switch id="alreadyPaid" bind:checked={alreadyPaid} />
      </div>
    {/if}

    <div class="space-y-2">
      <Label>Cuenta donde se cobra</Label>
      <AccountSelect {accounts} value={accountId} onChange={changeAccount} />
      {#if accountCurrency && currency !== accountCurrency}
        <p class="text-xs text-muted-foreground">
          La cuenta está en {accountCurrency}: cada cobro se convierte de {currency} con el tipo de cambio de ese día
          (tu proveedor en Mi perfil).
        </p>
      {/if}
    </div>

    <div class="space-y-2">
      <Label>Categoría (opcional)</Label>
      <CategorySelect {categories} kind="EXPENSE" value={categoryId} onChange={(id) => (categoryId = id)} />
    </div>

    {#if mode === "edit"}
      <div class="flex min-h-14 items-center justify-between gap-3 rounded-lg border px-4 py-3">
        <Label for="isActive" class="cursor-pointer text-[15px] font-normal">
          Suscripción activa
          <span class="mt-0.5 block text-[13px] text-subtle">En pausa no se cobra ni cuenta en tus totales</span>
        </Label>
        <Switch id="isActive" bind:checked={isActive} />
      </div>
    {/if}

    {#if error}
      <div class="rounded-md bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">{error}</div>
    {/if}

    <div
      data-dialog-actions=""
      class="sticky bottom-0 z-10 -mx-6 mt-auto flex flex-col-reverse gap-3 border-t bg-background px-6 py-4 max-sm:-mx-5 max-sm:px-5 max-sm:pb-[calc(1rem_+_var(--safe-bottom))] sm:flex-row sm:items-center justify-between [&>*:empty]:hidden [&>*]:w-full sm:[&>*]:w-auto"
    >
      {#if mode === "edit"}
        <Button variant="ghost" size="sm" onclick={onDelete} disabled={pending} class="text-destructive hover:text-destructive">
          <Trash2 class="h-4 w-4" />
          Eliminar
        </Button>
      {/if}
      <div class="flex gap-3 sm:ml-auto">
        <Button variant="outline" onclick={onClose}>Cancelar</Button>
        <Button type="submit" disabled={pending} class="flex-1 sm:flex-none">
          {#if pending}<Loader2 class="h-4 w-4 animate-spin" />{/if}
          {mode === "create" ? "Crear" : "Guardar"}
        </Button>
      </div>
    </div>
  </form>
</DialogContent>

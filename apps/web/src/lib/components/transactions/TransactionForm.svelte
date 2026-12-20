<script lang="ts">
  import { Dialog } from "bits-ui";
  import { Loader2, Tag, Trash2 } from "@lucide/svelte";
  import { apiFetch } from "@finanzas/client/api/client";
  import { uploadAttachments } from "@finanzas/client/attachments";
  import { formatCurrency, toDateTimeLocalValue } from "@finanzas/client/utils";
  import { isCardPayment } from "@finanzas/shared/account-types";
  import type { NewTransactionDefaults } from "@finanzas/shared/transaction-defaults";
  import AccountSelect, { type AccountOption } from "#lib/components/shared/AccountSelect.svelte";
  import CategoryIcon from "#lib/components/shared/CategoryIcon.svelte";
  import CategorySelect from "#lib/components/shared/CategorySelect.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import DateTimePicker from "#lib/components/ui/DateTimePicker.svelte";
  import DialogContent from "#lib/components/ui/DialogContent.svelte";
  import Input from "#lib/components/ui/Input.svelte";
  import Label from "#lib/components/ui/Label.svelte";
  import Segmented from "#lib/components/ui/Segmented.svelte";
  import Select from "#lib/components/ui/Select.svelte";
  import Switch from "#lib/components/ui/Switch.svelte";
  import { alert, confirm } from "#lib/confirm.svelte.ts";
  import { useRefreshData } from "#lib/queries.ts";
  import AttachmentsField from "./AttachmentsField.svelte";
  import DescriptionInput from "./DescriptionInput.svelte";
  import type { EditableTransaction, FormType, TransactionFormOptions } from "./types.ts";

  /**
   * Formulario de un movimiento, dentro de su diálogo. Se monta cada vez que
   * el diálogo se abre: empieza limpio al crear y con los datos actuales al
   * editar.
   */
  let {
    mode,
    options,
    transaction,
    defaults,
    onClose,
    onSaved,
  }: {
    mode: "create" | "edit";
    options: TransactionFormOptions;
    transaction?: EditableTransaction;
    /** Solo al crear: valores iniciales (p. ej. los filtros de la lista) */
    defaults?: NewTransactionDefaults;
    onClose: () => void;
    onSaved: () => void;
  } = $props();

  // Las opciones y el movimiento no cambian mientras el formulario está abierto
  // svelte-ignore state_referenced_locally
  const { creditAccounts, categories, attachmentsEnabled, descriptions } = options;
  // svelte-ignore state_referenced_locally
  const currencies = options.currencies ?? [];
  // svelte-ignore state_referenced_locally
  const rates = options.rates ?? {};
  // svelte-ignore state_referenced_locally
  const tx = transaction;
  // svelte-ignore state_referenced_locally
  const initial = defaults;
  // Las archivadas solo si ya eran del movimiento que se edita
  // svelte-ignore state_referenced_locally
  const accounts = [
    ...options.accounts,
    ...options.archivedAccounts.filter((a) => a.id === tx?.accountId || a.id === tx?.transferAccountId),
  ];

  const refreshData = useRefreshData();
  let pending = $state(false);
  let error = $state<string | null>(null);
  // Archivos elegidos que se suben al guardar
  let pendingFiles = $state<File[]>([]);

  const typeOf = (id: string | null | undefined) => accounts.find((a) => a.id === id)?.type;
  let type = $state<FormType>(
    !tx
      ? (initial?.type ?? "EXPENSE")
      : // Una transferencia a una tarjeta se edita como pago de tarjeta
        tx.type === "TRANSFER" && isCardPayment(typeOf(tx.accountId), typeOf(tx.transferAccountId))
        ? "CARD_PAYMENT"
        : tx.type
  );
  const isTransferLike = $derived(type === "TRANSFER" || type === "CARD_PAYMENT");
  // Un pago de tarjeta ya guardado solo deja cambiar el monto y la fecha
  const lockedCardPayment = $derived(mode === "edit" && type === "CARD_PAYMENT");
  // En un pago de tarjeta: se paga desde una cuenta que no es de crédito, a una tarjeta
  const payFromAccounts = accounts.filter((a) => a.type !== "CREDIT");
  const cardAccounts = accounts.filter((a) => a.type === "CREDIT");

  let amount = $state<number | null>(
    tx ? Math.abs(Number(tx.original?.amount ?? tx.amount)) : (initial?.amount ?? null)
  );
  // Fecha y hora en la zona del navegador ("YYYY-MM-DDTHH:mm")
  let date = $state(toDateTimeLocalValue(tx?.date ?? new Date()));
  let description = $state(tx?.description ?? initial?.description ?? "");
  let categoryId = $state(tx?.categoryId ?? initial?.categoryId ?? "");

  // Sin cuenta preseleccionada: con varias hay que elegirla (salvo que venga
  // del filtro); con una sola no hay nada que elegir. En un pago de tarjeta,
  // una tarjeta del filtro es el destino, no el origen
  // svelte-ignore state_referenced_locally
  const defaultIsCard = type === "CARD_PAYMENT" && typeOf(initial?.accountId) === "CREDIT";
  // svelte-ignore state_referenced_locally
  const originChoices = type === "CARD_PAYMENT" ? payFromAccounts : accounts;
  let accountId = $state(
    tx?.accountId ??
      (defaultIsCard ? undefined : initial?.accountId) ??
      (originChoices.length === 1 ? originChoices[0].id : "")
  );
  let transferAccountId = $state(tx?.transferAccountId ?? (defaultIsCard ? initial!.accountId! : ""));

  // Solo se transfiere entre cuentas de la misma moneda
  const sourceCurrency = $derived(accounts.find((a) => a.id === accountId)?.currency);
  // Moneda del monto: la de la cuenta, salvo que se elija otra (p. ej. una
  // compra de 20 USD con tarjeta en pesos: se guarda convertida)
  let currencyChoice = $state<string | null>(tx?.original?.currency ?? null);
  const sameCurrency = (list: AccountOption[]) =>
    sourceCurrency ? list.filter((a) => a.currency === sourceCurrency) : list;

  // MSI
  let isMsi = $state(tx?.isMsi ?? initial?.isMsi ?? false);
  let msiInstallments = $state<number | null>(tx?.msiInstallments ?? 3);

  // Solo permitir MSI si es gasto en crédito
  const canMsi = $derived(type === "EXPENSE" && creditAccounts.some((c) => c.id === accountId));
  // Otra moneda solo en gastos e ingresos (no transferencias ni MSI)
  const canForeign = $derived(!isTransferLike && !(mode === "create" && isMsi && canMsi) && !!sourceCurrency);
  const amountCurrency = $derived((canForeign && currencyChoice) || sourceCurrency);
  const currencyOptions = $derived(
    (sourceCurrency ? [...new Set([sourceCurrency, ...currencies])] : currencies).map((c) => ({ value: c, label: c }))
  );
  // Al editar uno ya convertido, sin cambiar moneda ni cuenta, el servidor
  // conserva la tasa con que se guardó
  const savedRate = $derived(
    tx?.original?.currency === amountCurrency && tx?.accountId === accountId ? (tx?.original?.rate ?? null) : null
  );
  // 1 de la moneda del monto = N de la cuenta
  const previewRate = $derived(
    amountCurrency && sourceCurrency && amountCurrency !== sourceCurrency
      ? (savedRate ??
          (rates[amountCurrency] && rates[sourceCurrency] ? rates[amountCurrency] / rates[sourceCurrency] : null))
      : undefined
  );
  // Lo cobrado en la moneda de la cuenta. null = lo calcula la tasa; si el
  // banco cobró otra cosa se escribe a mano y se guarda tal cual
  let chargedManual = $state<number | "" | null>(null);
  const chargedAuto = $derived(
    previewRate && amount !== null ? Math.round(Number(amount) * previewRate * 100) / 100 : null
  );
  const charged = $derived(chargedManual === null ? chargedAuto : chargedManual === "" ? null : chargedManual);

  const typeOptions = $derived([
    { value: "EXPENSE", label: "Gasto" },
    { value: "INCOME", label: "Ingreso" },
    { value: "TRANSFER", label: "Transferencia", short: "Transf." },
    // Sin tarjetas no hay nada que pagar
    ...(cardAccounts.length > 0 && payFromAccounts.length > 0 ? [{ value: "CARD_PAYMENT", label: "Pago de tarjeta", short: "Pago TDC" }] : []),
  ]);

  // Las categorías dependen del tipo: al cambiarlo, la elegida ya no aplica
  function onTypeChange(next: string) {
    const nextType = next as FormType;
    if (nextType !== type) categoryId = "";
    if (nextType === "CARD_PAYMENT") {
      // Quitar lo que no aplica: origen de crédito o destino que no es tarjeta
      if (typeOf(accountId) === "CREDIT") accountId = payFromAccounts.length === 1 ? payFromAccounts[0].id : "";
      if (typeOf(transferAccountId) !== "CREDIT") {
        transferAccountId = cardAccounts.length === 1 ? cardAccounts[0].id : "";
      }
    }
    type = nextType;
  }

  function onAccountChange(id: string) {
    accountId = id;
    const to = accounts.find((a) => a.id === transferAccountId);
    const from = accounts.find((a) => a.id === id);
    if (id === transferAccountId || (to && from && to.currency !== from.currency)) transferAccountId = "";
  }

  async function onsubmit(e: SubmitEvent) {
    e.preventDefault();
    error = null;

    if (!accountId) {
      error =
        type === "CARD_PAYMENT"
          ? "Selecciona la cuenta desde la que pagas"
          : type === "TRANSFER"
            ? "Selecciona la cuenta origen"
            : "Selecciona la cuenta";
      return;
    }
    if (isTransferLike && !transferAccountId) {
      error = type === "CARD_PAYMENT" ? "Selecciona la tarjeta a pagar" : "Selecciona la cuenta destino";
      return;
    }
    if (isTransferLike && transferAccountId === accountId) {
      error = "Las cuentas deben ser distintas";
      return;
    }

    pending = true;
    try {
      const body: Record<string, unknown> = {
        type: isTransferLike ? "TRANSFER" : type,
        amount: Number(amount),
        // Instante exacto (con zona): el servidor no sabe la hora local
        date: new Date(date).toISOString(),
        description,
        categoryId: isTransferLike ? null : categoryId || null,
        accountId,
        transferAccountId: isTransferLike ? transferAccountId : null,
        ...(amountCurrency && { currency: amountCurrency }),
        ...(previewRate !== undefined && chargedManual && { accountAmount: Number(chargedManual) }),
      };
      if (mode === "create" && isMsi && canMsi) {
        body.isMsi = true;
        body.msiInstallments = Number(msiInstallments);
      }

      const res = await apiFetch(mode === "create" ? "/api/transactions" : `/api/transactions/${tx!.id}`, {
        method: mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        error = data.error || "Error al guardar";
        return;
      }

      // Los adjuntos necesitan el id: se suben después de guardar. En una
      // compra a MSI van en la compra (parent), no en las mensualidades
      const savedId: string = data.parent?.id ?? data.id;
      const uploadError = await uploadAttachments(savedId, pendingFiles);
      onSaved();
      refreshData();
      if (uploadError) {
        alert({
          title: "Los recibos no se subieron",
          description: `El movimiento se guardó, pero los recibos no: ${uploadError}`,
        });
      }
    } catch {
      error = "Error al guardar";
    } finally {
      pending = false;
    }
  }

  async function onDelete() {
    if (!tx) return;
    const ok = await confirm({
      title: "¿Eliminar este movimiento?",
      description: `"${tx.description}" se eliminará. Esta acción no se puede deshacer.`,
      confirmLabel: "Eliminar",
      destructive: true,
    });
    if (!ok) return;
    pending = true;
    const res = await apiFetch(`/api/transactions/${tx.id}`, { method: "DELETE" });
    pending = false;
    if (res.ok) {
      onSaved();
      refreshData();
    }
  }

  const card = $derived(cardAccounts.find((a) => a.id === transferAccountId));

  const SAVE_LABEL: Record<FormType, string> = {
    EXPENSE: "Guardar gasto",
    INCOME: "Guardar ingreso",
    TRANSFER: "Guardar transferencia",
    CARD_PAYMENT: "Guardar pago",
  };

  /** "$", "€"…; las que no tienen símbolo corto usan su código */
  const symbol = $derived(
    new Intl.NumberFormat("es-MX", {
      style: "currency",
      currency: amountCurrency ?? "MXN",
      currencyDisplay: "narrowSymbol",
    })
      .formatToParts(0)
      .find((p) => p.type === "currency")?.value ?? "$"
  );
</script>

<DialogContent
  sheet
  class="sm:max-w-[560px]"
  onOpenAutoFocus={(e) => {
    // Al crear se empieza por el monto, no por el tipo
    if (mode !== "create") return;
    e.preventDefault();
    document.getElementById("amount")?.focus();
  }}
>
  <div class="flex flex-col space-y-1.5 text-center sm:text-left">
    <Dialog.Title class="text-lg font-semibold leading-none tracking-tight">
      {mode === "create" ? "Nuevo movimiento" : "Editar movimiento"}
    </Dialog.Title>
    <Dialog.Description class="sr-only">Datos del movimiento</Dialog.Description>
  </div>

  <form {onsubmit} class="flex min-w-0 flex-col gap-4">
    <Segmented
      value={type}
      onChange={onTypeChange}
      options={typeOptions}
      disabled={lockedCardPayment}
      aria-label="Tipo"
      class="[&>*]:flex-1 [&>*]:px-1"
    />

    <div class="space-y-2">
      <Label for="amount">Monto</Label>
      <div class="flex gap-2">
        <div class="relative min-w-0 flex-1">
          <span class="pointer-events-none absolute inset-y-0 left-4 flex items-center text-xl text-subtle">{symbol}</span>
          <Input
            id="amount"
            type="number"
            step="0.01"
            min="0.01"
            placeholder="0.00"
            bind:value={amount}
            required
            class="h-16 pr-4 text-[1.75rem] font-semibold tracking-[-0.02em] tabular-nums {symbol.length > 1
              ? 'pl-[4.5rem]'
              : 'pl-10'}"
          />
        </div>
        {#if canForeign && currencyOptions.length > 1}
          <Select
            value={amountCurrency ?? ""}
            onValueChange={(c) => (currencyChoice = c)}
            options={currencyOptions}
            class="h-16 w-24 shrink-0"
            aria-label="Moneda del monto"
          />
        {/if}
      </div>
    </div>

    {#if previewRate !== undefined}
      <div class="-mt-2 space-y-2">
        {#if previewRate === null && chargedManual === null}
          <p class="text-xs text-muted-foreground">
            <span class="text-warning">
              Sin tipo de cambio {amountCurrency}→{sourceCurrency}: revisa tu proveedor en Mi perfil
            </span>
            o
            <button type="button" onclick={() => (chargedManual = "")} class="text-primary hover:underline">
              escribe cuánto se cobró
            </button>
          </p>
        {:else}
          <Label for="charged">Se cobró en {sourceCurrency}</Label>
          <Input
            id="charged"
            type="number"
            step="0.01"
            min="0.01"
            value={charged}
            oninput={(e) => {
              const v = e.currentTarget.value;
              chargedManual = v === "" ? "" : parseFloat(v);
            }}
            required={chargedManual !== null}
          />
          <p class="text-xs text-muted-foreground">
            {#if chargedManual !== null}
              {chargedManual && amount
                ? `1 ${amountCurrency} = ${(Number(chargedManual) / Number(amount)).toFixed(4)} ${sourceCurrency}, según lo que escribiste`
                : "Escribe lo que aparece en tu estado de cuenta"}
              {#if previewRate}
                ·
                <button type="button" onclick={() => (chargedManual = null)} class="text-primary hover:underline">
                  Usar el tipo de cambio
                </button>
              {/if}
            {:else}
              1 {amountCurrency} = {previewRate!.toFixed(4)} {sourceCurrency}{savedRate
                ? ", la tasa con que se guardó"
                : ", tipo de cambio de hoy"}. Si tu banco cobró otra cantidad, corrígela aquí
            {/if}
          </p>
        {/if}
      </div>
    {/if}

    <div class="space-y-2">
      <Label for="description">Descripción</Label>
      <DescriptionInput
        id="description"
        value={description}
        onChange={(v) => (description = v)}
        known={descriptions ?? []}
        placeholder="Ej. Comida, salario, etc."
        required
        disabled={lockedCardPayment}
      />
    </div>

    <div class="grid gap-4 sm:grid-cols-2 sm:gap-3">
      <div class="min-w-0 space-y-2">
        <Label>{type === "CARD_PAYMENT" ? "Pagar desde" : type === "TRANSFER" ? "Cuenta origen" : "Cuenta"}</Label>
        <AccountSelect
          accounts={type === "CARD_PAYMENT" ? payFromAccounts : accounts}
          value={accountId}
          onChange={onAccountChange}
          disabled={lockedCardPayment}
        />
      </div>
      <div class="min-w-0 space-y-2">
        <Label for="date">Fecha y hora</Label>
        <DateTimePicker id="date" value={date} onChange={(v) => (date = v)} />
      </div>
    </div>

    {#if type === "TRANSFER"}
      <div class="space-y-2">
        <Label>Cuenta destino</Label>
        <AccountSelect
          accounts={sameCurrency(accounts)}
          value={transferAccountId}
          onChange={(id) => (transferAccountId = id)}
          placeholder="Selecciona cuenta destino"
          excludeId={accountId}
        />
      </div>
    {/if}

    {#if type === "CARD_PAYMENT"}
      <div class="space-y-2">
        <Label>Tarjeta a pagar</Label>
        <AccountSelect
          accounts={sameCurrency(cardAccounts)}
          value={transferAccountId}
          onChange={(id) => (transferAccountId = id)}
          placeholder="Selecciona la tarjeta"
          disabled={lockedCardPayment}
        />
        <!-- Al editar, la deuda ya incluye este pago: no tiene caso -->
        {#if !lockedCardPayment && card}
          {#if card.balance <= 0}
            <p class="text-xs text-muted-foreground">Esta tarjeta no tiene deuda</p>
          {:else}
            <p class="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
              Deuda actual: <span class="tabular-nums text-destructive">{formatCurrency(card.balance, card.currency)}</span>
              <button type="button" onclick={() => (amount = card.balance)} class="text-primary hover:underline">
                Pagar todo
              </button>
            </p>
          {/if}
        {/if}
      </div>
    {/if}

    {#if mode === "create" && canMsi}
      <div class="space-y-3 rounded-lg border p-4">
        <div class="flex items-center justify-between gap-3">
          <Label for="isMsi" class="cursor-pointer text-[15px] font-normal">Compra a meses sin intereses</Label>
          <Switch id="isMsi" bind:checked={isMsi} />
        </div>
        {#if isMsi}
          <div class="flex flex-wrap items-center gap-2">
            {#each [3, 6, 12] as months (months)}
              <button
                type="button"
                aria-pressed={Number(msiInstallments) === months}
                onclick={() => (msiInstallments = months)}
                class="h-9 rounded-full border px-3.5 text-[13px] text-muted-foreground aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:font-semibold aria-pressed:text-primary"
              >
                {months} meses
              </button>
            {/each}
            <Input
              id="msiInstallments"
              type="number"
              min={2}
              max={48}
              bind:value={msiInstallments}
              required
              aria-label="Número de mensualidades"
              class="h-9 w-16 text-center"
            />
            {#if amount && msiInstallments && Number(msiInstallments) > 0}
              <span class="ml-auto text-[13px] tabular-nums text-subtle">
                {formatCurrency(Number(amount) / Number(msiInstallments), sourceCurrency)} al mes
              </span>
            {/if}
          </div>
        {/if}
      </div>
    {/if}

    {#if type === "CARD_PAYMENT"}
      <!-- La categoría la pone el sistema -->
      <div class="flex items-center gap-2 rounded-md border border-dashed px-3 py-2 text-sm">
        <CategoryIcon icon="credit-card" color="#60a5fa" size="sm" />
        <span>Categoría: <span class="font-medium">Pago de tarjeta</span></span>
        <span class="ml-auto text-xs text-muted-foreground">automática</span>
      </div>
    {:else}
      <div class="space-y-2">
        <Label class="flex items-center gap-1">
          <Tag class="h-3 w-3" />
          Categoría (opcional)
        </Label>
        <CategorySelect
          categories={categories ?? []}
          kind={type === "INCOME" ? "INCOME" : "EXPENSE"}
          value={categoryId}
          onChange={(id) => (categoryId = id)}
          disabled={isTransferLike}
        />
      </div>
    {/if}

    {#if lockedCardPayment}
      <p class="text-xs text-muted-foreground">
        En un pago de tarjeta solo puedes cambiar el monto y la fecha. Para usar otras cuentas, elimínalo y
        regístralo de nuevo.
      </p>
    {/if}

    {#if attachmentsEnabled}
      <AttachmentsField
        transactionId={tx?.id}
        pending={pendingFiles}
        onPendingChange={(files) => (pendingFiles = files)}
      />
    {/if}

    {#if error}
      <div class="rounded-md bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">{error}</div>
    {/if}

    <div
      data-dialog-actions=""
      class="sticky bottom-0 z-10 -mx-6 mt-auto flex max-sm:-mx-5 max-sm:px-5 flex-col-reverse gap-3 border-t bg-background px-6 py-4 max-sm:pb-[calc(1rem_+_var(--safe-bottom))] sm:flex-row sm:items-center justify-between [&>*:empty]:hidden [&>*]:w-full sm:[&>*]:w-auto"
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
          {mode === "create" ? SAVE_LABEL[type] : "Guardar"}
        </Button>
      </div>
    </div>
  </form>
</DialogContent>

<script lang="ts">
  import { onMount } from "svelte";
  import { Dialog } from "bits-ui";
  import { Loader2, Trash2 } from "@lucide/svelte";
  import type { WishlistItemDTO } from "@finanzas/api/lib/queries/wishlist";
  import { apiFetch } from "@finanzas/client/api/client";
  import { formatCurrency } from "@finanzas/client/utils";
  import { normalizeUrl } from "@finanzas/shared/wishlist";
  import Button from "#lib/components/ui/Button.svelte";
  import DialogContent from "#lib/components/ui/DialogContent.svelte";
  import Input from "#lib/components/ui/Input.svelte";
  import Label from "#lib/components/ui/Label.svelte";
  import Select from "#lib/components/ui/Select.svelte";
  import Switch from "#lib/components/ui/Switch.svelte";
  import { useRefreshData } from "#lib/queries.ts";
  import { removeItem } from "./actions.ts";

  /** Formulario de un producto de la wishlist; se monta cada vez que se abre el diálogo */
  let {
    currencies,
    item,
    url: initialUrl,
    onClose,
  }: {
    /** Monedas del usuario (la principal primero) */
    currencies: string[];
    /** El que se edita; sin él se agrega uno */
    item?: WishlistItemDTO;
    /** Link ya pegado, al agregar */
    url?: string;
    onClose: () => void;
  } = $props();

  // El producto no cambia mientras el formulario está abierto
  // svelte-ignore state_referenced_locally
  const it = item;
  const mode = it ? "edit" : "create";

  const refreshData = useRefreshData();
  let pending = $state(false);
  let error = $state<string | null>(null);
  let name = $state(it?.name ?? "");
  // svelte-ignore state_referenced_locally
  let url = $state(it?.url ?? initialUrl ?? "");
  let price = $state<number | null>(it?.price ?? null);
  // svelte-ignore state_referenced_locally
  let currency = $state(it?.currency ?? currencies[0]);
  let targetPrice = $state<number | null>(it?.targetPrice ?? null);
  let purchased = $state(it?.purchased ?? false);
  const currencyOptions = $derived([...new Set([...currencies, currency])].map((c) => ({ value: c, label: c })));
  const priceChanged = $derived(mode === "edit" && price !== null && price !== it?.price);

  // Con el link ya pegado, sigue el nombre. Después del foco que pone el diálogo
  onMount(() => {
    if (!initialUrl) return;
    const t = setTimeout(() => document.getElementById("wish-name")?.focus());
    return () => clearTimeout(t);
  });

  async function onsubmit(e: SubmitEvent) {
    e.preventDefault();
    error = null;
    if (url.trim() && !normalizeUrl(url)) {
      error = "El link no es válido";
      return;
    }
    pending = true;
    try {
      const body = {
        name,
        url: url.trim() || null,
        price: Number(price),
        currency,
        targetPrice: targetPrice === null ? null : Number(targetPrice),
        ...(mode === "edit" && { purchased }),
      };
      const res = await apiFetch(mode === "create" ? "/api/wishlist" : `/api/wishlist/${it!.id}`, {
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
    if (!it) return;
    pending = true;
    const removed = await removeItem(it);
    pending = false;
    if (!removed) return;
    onClose();
    refreshData();
  }
</script>

<DialogContent sheet>
  <div class="flex flex-col space-y-1.5 text-center sm:text-left">
    <Dialog.Title class="text-lg font-semibold leading-none tracking-tight">
      {mode === "create" ? "Agregar a la wishlist" : "Editar producto"}
    </Dialog.Title>
    <Dialog.Description class="sr-only">Datos del producto</Dialog.Description>
  </div>

  <form {onsubmit} class="flex min-w-0 flex-col gap-4">
    <div class="space-y-2">
      <Label for="wish-url">Link (opcional)</Label>
      <Input
        id="wish-url"
        inputmode="url"
        autocomplete="off"
        bind:value={url}
        placeholder="Pega el link de Amazon, MercadoLibre…"
      />
    </div>

    <div class="space-y-2">
      <Label for="wish-name">Producto</Label>
      <Input id="wish-name" bind:value={name} placeholder="Ej. Audífonos Sony WH-1000XM5" maxlength={200} required />
    </div>

    <div class="grid grid-cols-2 gap-3">
      <div class="space-y-2">
        <Label for="wish-price">Precio actual</Label>
        <div class="flex gap-2">
          <Input id="wish-price" type="number" inputmode="decimal" step="0.01" min="0.01" bind:value={price} required />
          <Select
            value={currency}
            onValueChange={(v) => (currency = v)}
            options={currencyOptions}
            class="w-24 shrink-0"
            aria-label="Moneda del precio"
          />
        </div>
      </div>
      <div class="space-y-2">
        <Label for="wish-target">Precio objetivo (opcional)</Label>
        <Input id="wish-target" type="number" inputmode="decimal" step="0.01" min="0.01" bind:value={targetPrice} />
      </div>
    </div>

    <p class="-mt-1 text-xs text-muted-foreground">
      {priceChanged
        ? `Se guardará ${formatCurrency(it!.price, it!.currency)} como precio anterior para ver cuánto cambió.`
        : "Cuando el precio llegue a tu objetivo, se marca en la lista."}
    </p>

    {#if mode === "edit"}
      <div class="flex min-h-14 items-center justify-between gap-3 rounded-lg border px-4 py-3">
        <Label for="wish-purchased" class="cursor-pointer text-[15px] font-normal">
          Ya lo compré
          <span class="mt-0.5 block text-[13px] text-subtle">Pasa a «Comprados» y deja de sumar al total</span>
        </Label>
        <Switch id="wish-purchased" bind:checked={purchased} />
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
          {mode === "create" ? "Agregar" : "Guardar"}
        </Button>
      </div>
    </div>
  </form>
</DialogContent>

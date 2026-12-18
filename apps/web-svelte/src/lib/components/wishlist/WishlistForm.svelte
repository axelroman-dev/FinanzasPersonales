<script lang="ts">
  import { Dialog } from "bits-ui";
  import { Loader2, Trash2 } from "@lucide/svelte";
  import { apiFetch } from "@finanzas/client/api/client";
  import { formatCurrency } from "@finanzas/client/utils";
  import { normalizeUrl } from "@finanzas/shared/wishlist";
  import Button from "#lib/components/ui/Button.svelte";
  import Checkbox from "#lib/components/ui/Checkbox.svelte";
  import DialogContent from "#lib/components/ui/DialogContent.svelte";
  import Input from "#lib/components/ui/Input.svelte";
  import Label from "#lib/components/ui/Label.svelte";
  import Select from "#lib/components/ui/Select.svelte";
  import { confirm } from "#lib/confirm.svelte.ts";
  import { useRefreshData } from "#lib/queries.ts";
  import type { WishlistFormData } from "./types.ts";

  /** Formulario de un producto de la wishlist; se monta cada vez que se abre el diálogo */
  let {
    mode,
    currencies,
    item,
    onClose,
  }: {
    mode: "create" | "edit";
    /** Monedas del usuario (la principal primero) */
    currencies: string[];
    item?: WishlistFormData;
    onClose: () => void;
  } = $props();

  // El producto no cambia mientras el formulario está abierto
  // svelte-ignore state_referenced_locally
  const it = item;

  const refreshData = useRefreshData();
  let pending = $state(false);
  let error = $state<string | null>(null);
  let name = $state(it?.name ?? "");
  let url = $state(it?.url ?? "");
  let price = $state<number | null>(it?.price ?? null);
  // svelte-ignore state_referenced_locally
  let currency = $state(it?.currency ?? currencies[0]);
  let targetPrice = $state<number | null>(it?.targetPrice ?? null);
  let purchased = $state(it?.purchased ?? false);
  const currencyOptions = $derived([...new Set([...currencies, currency])].map((c) => ({ value: c, label: c })));
  const priceChanged = $derived(mode === "edit" && price !== null && price !== it?.price);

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
    const ok = await confirm({
      title: "¿Eliminar de la wishlist?",
      description: `"${it.name}" se quitará de tu wishlist.`,
      confirmLabel: "Eliminar",
      destructive: true,
    });
    if (!ok) return;
    pending = true;
    const res = await apiFetch(`/api/wishlist/${it.id}`, { method: "DELETE" });
    pending = false;
    if (res.ok) {
      onClose();
      refreshData();
    }
  }
</script>

<DialogContent>
  <div class="flex flex-col space-y-1.5 text-center sm:text-left">
    <Dialog.Title class="text-lg font-semibold leading-none tracking-tight">
      {mode === "create" ? "Agregar a la wishlist" : "Editar producto"}
    </Dialog.Title>
    <Dialog.Description class="sr-only">Datos del producto</Dialog.Description>
  </div>

  <form {onsubmit} class="space-y-4">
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
          <Input id="wish-price" type="number" step="0.01" min="0.01" bind:value={price} required />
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
        <Input id="wish-target" type="number" step="0.01" min="0.01" bind:value={targetPrice} />
      </div>
    </div>

    <p class="-mt-1 text-xs text-muted-foreground">
      {priceChanged
        ? `Se guardará ${formatCurrency(it!.price, it!.currency)} como precio anterior para ver cuánto cambió.`
        : "Cuando el precio llegue a tu objetivo, se marca en la lista."}
    </p>

    {#if mode === "edit"}
      <div class="flex items-center space-x-2">
        <Checkbox id="wish-purchased" bind:checked={purchased} />
        <Label for="wish-purchased" class="text-sm cursor-pointer">Ya lo compré (deja de sumar al total)</Label>
      </div>
    {/if}

    {#if error}
      <div class="rounded-md bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">{error}</div>
    {/if}

    <div
      data-dialog-actions=""
      class="sticky bottom-0 z-10 -mx-6 flex flex-col-reverse gap-3 border-t bg-background px-6 py-4 sm:flex-row sm:items-center justify-between [&>*:empty]:hidden [&>*]:w-full sm:[&>*]:w-auto"
    >
      {#if mode === "edit"}
        <Button variant="ghost" size="sm" onclick={onDelete} disabled={pending} class="text-destructive hover:text-destructive">
          <Trash2 class="h-4 w-4" />
          Eliminar
        </Button>
      {/if}
      <div class="flex flex-col-reverse gap-3 sm:ml-auto sm:flex-row [&>*]:w-full sm:[&>*]:w-auto">
        <Button variant="outline" onclick={onClose}>Cancelar</Button>
        <Button type="submit" disabled={pending}>
          {#if pending}<Loader2 class="h-4 w-4 animate-spin" />{/if}
          {mode === "create" ? "Agregar" : "Guardar"}
        </Button>
      </div>
    </div>
  </form>
</DialogContent>

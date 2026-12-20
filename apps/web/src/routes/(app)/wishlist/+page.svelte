<script lang="ts">
  import { Dialog } from "bits-ui";
  import { Check, ChevronLeft, Heart, Link, Plus } from "@lucide/svelte";
  import type { WishlistItemDTO } from "@finanzas/api/lib/queries/wishlist";
  import Amount from "#lib/components/shared/Amount.svelte";
  import PageError from "#lib/components/shared/PageError.svelte";
  import PageSkeleton from "#lib/components/shared/PageSkeleton.svelte";
  import RatesNotice from "#lib/components/shared/RatesNotice.svelte";
  import NewTransactionFab from "#lib/components/transactions/NewTransactionFab.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import WishlistForm from "#lib/components/wishlist/WishlistForm.svelte";
  import WishlistList from "#lib/components/wishlist/WishlistList.svelte";
  import { createMe, createTransactionFormOptions, createWishlist } from "#lib/queries.ts";

  /** Página de Wishlist: lee de la API (ver lib/queries/wishlist de la API) */
  const me = createMe();
  const wishlist = createWishlist();
  // Solo para registrar movimientos: la página no lo espera
  const formOptions = createTransactionFormOptions();

  const error = $derived(me.error ?? wishlist.error);
  let form = $state<{ editing?: WishlistItemDTO; url?: string } | null>(null);
  let link = $state("");

  /** El link pegado arriba abre el formulario con él ya puesto */
  function addFromLink(e: SubmitEvent) {
    e.preventDefault();
    form = { url: link.trim() };
    link = "";
  }

  const label = "text-xs text-subtle lg:font-semibold lg:uppercase lg:tracking-[0.08em]";
  const value = "text-[17px] font-semibold tabular-nums tracking-[-0.02em] lg:text-[26px] lg:leading-9";
</script>

{#if error}
  <PageError what="la wishlist" {error} />
{:else if !me.data || !wishlist.data}
  <PageSkeleton />
{:else}
  {@const { items, summary, rates } = wishlist.data}
  <div class="mx-auto max-w-[1136px] space-y-7 px-5 pb-28 pt-6 lg:space-y-8 lg:px-12 lg:pb-14 lg:pt-10">
    <header class="flex items-center justify-between gap-4">
      <div class="flex min-w-0 items-center gap-1">
        <a
          href="/more/"
          aria-label="Volver a Más"
          class="-ml-2.5 flex h-11 w-9 shrink-0 items-center justify-center text-muted-foreground lg:hidden"
        >
          <ChevronLeft class="h-5 w-5" />
        </a>
        <h1 class="page-title">Wishlist</h1>
      </div>
      {#if items.length > 0}
        <Button
          variant="outline"
          aria-label="Agregar producto"
          class="shrink-0 max-sm:w-11 max-sm:px-0 lg:hidden"
          onclick={() => (form = {})}
        >
          <Plus class="h-4 w-4" /><span class="max-sm:hidden">Agregar producto</span>
        </Button>
      {/if}
    </header>

    {#if items.length === 0}
      <div class="flex flex-col items-center gap-2 py-14 text-center">
        <div class="mb-2 flex h-14 w-14 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
          <Heart class="h-6 w-6" strokeWidth={1.6} />
        </div>
        <h2 class="text-lg font-semibold">Tu wishlist está vacía</h2>
        <p class="text-[15px] text-muted-foreground">Pega el link de un producto de Amazon, Mercado Libre o cualquier tienda.</p>
        <Button class="mt-3" onclick={() => (form = {})}><Plus class="h-4 w-4" />Agregar el primero</Button>
      </div>
    {:else}
      <form onsubmit={addFromLink} class="hidden gap-3 lg:flex">
        <label class="flex h-11 min-w-0 flex-1 items-center gap-3 rounded-lg border bg-card px-4 focus-within:ring-2 focus-within:ring-ring">
          <Link class="h-4 w-4 shrink-0 text-subtle" aria-hidden="true" />
          <span class="sr-only">Link del producto</span>
          <input
            bind:value={link}
            inputmode="url"
            autocomplete="off"
            placeholder="Pega el link de un producto para agregarlo"
            class="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-subtle"
          />
        </label>
        <Button type="submit" class="h-11 px-5" aria-label="Agregar producto">Agregar</Button>
      </form>

      <div class="space-y-3 border-b pb-6 lg:pb-8">
        <dl class="flex flex-wrap gap-x-10 gap-y-3 max-lg:justify-between lg:gap-x-14">
          <div class="space-y-1">
            <dt class={label}>Total</dt>
            <dd><Amount value={summary.total} currency={rates.base} class={value} /></dd>
          </div>
          <div class="space-y-1">
            <dt class={label}>Por comprar</dt>
            <dd class={value}>{summary.pendingCount}</dd>
          </div>
          <div class="space-y-1">
            <dt class="{label} max-lg:hidden">En precio objetivo</dt>
            <dt class="{label} lg:hidden">En objetivo</dt>
            <dd class="{value} {summary.atTargetCount > 0 ? 'text-success' : ''}">
              {#if summary.atTargetCount > 0}<Check class="mr-1 inline h-5 w-5 align-[-2px] lg:h-6 lg:w-6" aria-hidden="true" />{/if}{summary.atTargetCount}
            </dd>
          </div>
        </dl>
        <p class="text-[13px] text-subtle">
          Los precios se actualizan a mano: abre el link, revisa el precio y edítalo. El anterior se guarda para ver cuánto
          cambió. Lo comprado deja de sumar.
        </p>
        <RatesNotice {rates} />
      </div>

      <WishlistList {items} onEdit={(editing) => (form = { editing })} />
    {/if}
  </div>

  <Dialog.Root bind:open={() => form !== null, (open) => !open && (form = null)}>
    {#if form}
      <WishlistForm currencies={me.data.currencies} item={form.editing} url={form.url} onClose={() => (form = null)} />
    {/if}
  </Dialog.Root>
  {#if formOptions.data && formOptions.data.accounts.length > 0}<NewTransactionFab options={formOptions.data} />{/if}
{/if}

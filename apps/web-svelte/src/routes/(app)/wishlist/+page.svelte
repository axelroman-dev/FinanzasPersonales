<script lang="ts">
  import { Heart, Plus } from "@lucide/svelte";
  import { formatCurrency } from "@finanzas/client/utils";
  import PageError from "#lib/components/shared/PageError.svelte";
  import PageSkeleton from "#lib/components/shared/PageSkeleton.svelte";
  import RatesNotice from "#lib/components/shared/RatesNotice.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import Card from "#lib/components/ui/Card.svelte";
  import WishlistDialog from "#lib/components/wishlist/WishlistDialog.svelte";
  import WishlistRow from "#lib/components/wishlist/WishlistRow.svelte";
  import { createMe, createWishlist } from "#lib/queries.ts";

  /** Página de Wishlist: lee de la API (ver lib/queries/wishlist de la API) */
  const me = createMe();
  const wishlist = createWishlist();

  const error = $derived(me.error ?? wishlist.error);
</script>

{#if error}
  <PageError what="la wishlist" {error} width="max-w-5xl" />
{:else if !me.data || !wishlist.data}
  <PageSkeleton width="max-w-5xl" />
{:else}
  {@const currencies = me.data.currencies}
  {@const { items, summary, rates } = wishlist.data}
  {@const pending = items.filter((i) => !i.purchased)}
  {@const purchased = items.filter((i) => i.purchased)}
  <div class="p-4 sm:p-6 md:p-8 space-y-6 max-w-5xl mx-auto">
    <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl sm:text-3xl font-bold tracking-tight">Wishlist</h1>
        <p class="text-muted-foreground">Lo que quieres comprar, con su link para ir a verlo</p>
      </div>
      <WishlistDialog mode="create" {currencies}>
        {#snippet trigger(props)}
          <Button {...props}><Plus class="h-4 w-4" />Agregar producto</Button>
        {/snippet}
      </WishlistDialog>
    </div>

    <Card>
      <div class="p-6 space-y-3">
        <div class="flex justify-between items-baseline">
          <p class="text-sm font-medium text-muted-foreground uppercase tracking-wider">Total de la wishlist</p>
          <p class="text-3xl font-bold tabular-nums">{formatCurrency(summary.total, rates.base)}</p>
        </div>
        <div class="grid grid-cols-2 gap-3 text-sm">
          <div>
            <p class="text-muted-foreground">Por comprar</p>
            <p class="font-semibold tabular-nums">{summary.pendingCount}</p>
          </div>
          <div>
            <p class="text-muted-foreground">En tu precio objetivo</p>
            <p class="font-semibold text-emerald-400 tabular-nums">{summary.atTargetCount}</p>
          </div>
        </div>
        <div class="pt-3 border-t space-y-1">
          <p class="text-xs text-muted-foreground">
            Los precios se actualizan a mano: abre el link, revisa el precio y edítalo. El anterior se guarda para ver si
            bajó. Lo que marques como comprado deja de sumar.
          </p>
          <RatesNotice {rates} />
        </div>
      </div>
    </Card>

    {#if items.length === 0}
      <Card class="border-dashed">
        <div class="flex flex-col items-center justify-center p-12 text-center">
          <Heart class="h-12 w-12 text-muted-foreground mb-4" />
          <h3 class="text-lg font-semibold mb-2">Tu wishlist está vacía</h3>
          <p class="text-sm text-muted-foreground mb-4">
            Pega el link de un producto de Amazon, MercadoLibre o cualquier tienda
          </p>
          <WishlistDialog mode="create" {currencies}>
            {#snippet trigger(props)}
              <Button {...props}><Plus class="h-4 w-4" />Agregar el primero</Button>
            {/snippet}
          </WishlistDialog>
        </div>
      </Card>
    {/if}

    <div class="space-y-2">
      {#each pending as item (item.id)}
        <WishlistRow {item} {currencies} />
      {/each}
    </div>

    {#if purchased.length > 0}
      <div class="space-y-2">
        <h2 class="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Comprados</h2>
        {#each purchased as item (item.id)}
          <WishlistRow {item} {currencies} />
        {/each}
      </div>
    {/if}
  </div>
{/if}

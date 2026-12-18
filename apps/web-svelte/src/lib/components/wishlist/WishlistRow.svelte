<script lang="ts">
  import { ExternalLink, Pencil } from "@lucide/svelte";
  import type { WishlistItemDTO } from "@finanzas/api/lib/queries/wishlist";
  import { formatCurrency, formatShortDate } from "@finanzas/client/utils";
  import { priceChangePercent, reachedTarget, storeLabel } from "@finanzas/shared/wishlist";
  import Badge from "#lib/components/ui/Badge.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import { buttonVariants } from "#lib/components/ui/button.ts";
  import Card from "#lib/components/ui/Card.svelte";
  import { cn } from "@finanzas/client/utils";
  import WishlistDialog from "./WishlistDialog.svelte";

  let { item, currencies }: { item: WishlistItemDTO; currencies: string[] } = $props();

  const change = $derived(priceChangePercent(item.price, item.previousPrice));
  const atTarget = $derived(!item.purchased && reachedTarget(item.price, item.targetPrice));
</script>

<Card class={item.purchased ? "opacity-60" : ""}>
  <div class="p-4 flex items-center justify-between gap-3">
    <div class="flex-1 min-w-0">
      <div class="flex flex-wrap items-center gap-2">
        <p class="font-medium truncate">{item.name}</p>
        {#if item.purchased}
          <Badge variant="secondary" class="text-xs">Comprado</Badge>
        {:else if atTarget}
          <Badge variant="success" class="text-xs">En tu precio objetivo</Badge>
        {/if}
        {#if !item.purchased && change !== null}
          <Badge variant={change < 0 ? "success" : "warning"} class="text-xs">
            {change < 0 ? "Bajó" : "Subió"} {Math.abs(change).toFixed(0)}%
          </Badge>
        {/if}
      </div>
      <p class="text-xs text-muted-foreground">
        {item.url ? storeLabel(item.url) : "Sin link"}{` • Precio del ${formatShortDate(item.priceUpdatedAt)}`}{item.previousPrice !==
          null && change !== null
          ? ` • Antes ${formatCurrency(item.previousPrice, item.currency)}`
          : ""}{item.targetPrice !== null ? ` • Objetivo ${formatCurrency(item.targetPrice, item.currency)}` : ""}
      </p>
    </div>
    <div class="flex items-center gap-1">
      <p class="mr-2 text-lg font-semibold tabular-nums">{formatCurrency(item.price, item.currency)}</p>
      {#if item.url}
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Abrir ${item.name} en ${storeLabel(item.url)}`}
          class={cn(buttonVariants({ variant: "ghost", size: "icon" }), "h-8 w-8")}
        >
          <ExternalLink class="h-3.5 w-3.5" />
        </a>
      {/if}
      <WishlistDialog
        mode="edit"
        {currencies}
        item={{
          id: item.id,
          name: item.name,
          url: item.url,
          price: item.price,
          currency: item.currency,
          targetPrice: item.targetPrice,
          purchased: item.purchased,
        }}
      >
        {#snippet trigger(props)}
          <Button {...props} variant="ghost" size="icon" class="h-8 w-8" aria-label={`Editar ${item.name}`}>
            <Pencil class="h-3.5 w-3.5" />
          </Button>
        {/snippet}
      </WishlistDialog>
    </div>
  </div>
</Card>

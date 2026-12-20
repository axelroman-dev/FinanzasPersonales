<script lang="ts">
  import { DropdownMenu } from "bits-ui";
  import { Check, ExternalLink, Loader2, MoreHorizontal, ShoppingBag, SquarePen, Trash2, Undo2 } from "@lucide/svelte";
  import type { WishlistItemDTO } from "@finanzas/api/lib/queries/wishlist";
  import { reachedTarget, storeLabel } from "@finanzas/shared/wishlist";
  import Button from "#lib/components/ui/Button.svelte";
  import DropdownMenuContent from "#lib/components/ui/DropdownMenuContent.svelte";
  import DropdownMenuItem from "#lib/components/ui/DropdownMenuItem.svelte";
  import DropdownMenuSeparator from "#lib/components/ui/DropdownMenuSeparator.svelte";
  import { formatMoney } from "#lib/money.ts";
  import { useRefreshData } from "#lib/queries.ts";
  import { removeItem, setPurchased } from "./actions.ts";
  import { priceChange, splitWishlist } from "./wishlist.ts";

  /**
   * Por comprar: una tabla en pantallas anchas y una lista en las demás; los
   * comprados, aparte. Toda la fila abre su formulario. Cada precio va en su moneda.
   */
  let { items, onEdit }: { items: WishlistItemDTO[]; onEdit: (item: WishlistItemDTO) => void } = $props();

  const refreshData = useRefreshData();
  let pending = $state<string | null>(null);
  const split = $derived(splitWishlist(items));

  async function run(item: WishlistItemDTO, action: () => Promise<boolean>) {
    pending = item.id;
    const changed = await action();
    pending = null;
    if (changed) refreshData();
  }

  const shortDate = (iso: string) => new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short" });
  const head = "pb-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-subtle";
  const cover =
    "absolute inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
</script>

{#if split.pending.length > 0}
  <div class="xl:grid xl:grid-cols-[minmax(0,1fr)_auto_auto_auto_auto] xl:gap-x-8">
    <div aria-hidden="true" class="col-span-full hidden border-b xl:grid xl:grid-cols-subgrid">
      <span class={head}>Artículo</span>
      <span class="{head} text-right">Precio actual</span>
      <span class="{head} text-right">Objetivo</span>
      <span class={head}>Cambio</span>
    </div>
    <div class="divide-y xl:contents">
      {#each split.pending as item (item.id)}{@render row(item)}{/each}
    </div>
  </div>
{:else}
  <p class="text-[15px] text-muted-foreground">Ya compraste todo lo de tu lista.</p>
{/if}

{#if split.purchased.length > 0}
  <section>
    <h2 class="pb-1 text-xs font-semibold uppercase tracking-[0.08em] text-subtle">
      Comprados · {split.purchased.length}
    </h2>
    <div class="divide-y">
      {#each split.purchased as item (item.id)}
        <div role="group" aria-label={item.name} class="relative flex min-h-[52px] items-center gap-4 py-2 hover:bg-secondary/40">
          <button type="button" onclick={() => onEdit(item)} aria-label="Editar {item.name}" class={cover}></button>
          <p class="min-w-0 flex-1 break-words text-[15px] text-muted-foreground">
            {item.name}<span class="text-[13px] text-subtle">
              {item.url ? ` · ${storeLabel(item.url)}` : ""}{item.purchasedAt ? ` · comprado ${shortDate(item.purchasedAt)}` : ""}
            </span>
          </p>
          <p class="shrink-0 text-[15px] tabular-nums text-muted-foreground">{formatMoney(item.price, item.currency)}</p>
          {@render menu(item)}
        </div>
      {/each}
    </div>
  </section>
{/if}

{#snippet row(item: WishlistItemDTO)}
  {@const atTarget = reachedTarget(item.price, item.targetPrice)}
  {@const change = priceChange(item)}
  <div
    role="group"
    aria-label={item.name}
    class="relative flex min-h-[68px] items-center gap-4 py-2.5 hover:bg-secondary/40 xl:col-span-full xl:grid xl:min-h-[66px] xl:grid-cols-subgrid xl:gap-x-8 xl:border-b xl:last:border-b-0"
  >
    <button type="button" onclick={() => onEdit(item)} aria-label="Editar {item.name}" class={cover}></button>

    <div class="min-w-0 flex-1 space-y-0.5">
      <p class="break-words text-[15px] font-medium">{item.name}</p>
      <p class="text-[13px] text-subtle">
        {item.url ? storeLabel(item.url) : "Sin link"}{#if item.targetPrice !== null}<span class="xl:hidden"
            >{` · objetivo ${formatMoney(item.targetPrice, item.currency)}`}</span
          >{/if}
      </p>
      {#if atTarget}
        <p class="pt-1 text-[13px] font-medium text-success xl:hidden">
          <Check class="mr-0.5 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />Llegó a tu precio
        </p>
      {/if}
    </div>
    <div class="shrink-0 space-y-0.5 text-right">
      <p class="text-[15px] font-semibold tabular-nums">{formatMoney(item.price, item.currency)}</p>
      <p class="text-[13px] xl:hidden">{@render changeText(change, item.currency)}</p>
    </div>
    <p class="hidden text-right text-[15px] tabular-nums text-muted-foreground xl:block">
      {item.targetPrice === null ? "—" : formatMoney(item.targetPrice, item.currency)}
    </p>
    <div class="hidden items-center gap-3 whitespace-nowrap text-[15px] xl:flex">
      {@render changeText(change, item.currency)}
      {#if atTarget}
        <span class="inline-flex h-6 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold text-success">
          <Check class="h-3 w-3" aria-hidden="true" />En objetivo
        </span>
      {/if}
    </div>
    <div class="relative z-10 hidden items-center justify-end gap-2 xl:flex">
      {#if atTarget}
        <Button
          variant="outline"
          size="sm"
          disabled={pending !== null}
          onclick={() => run(item, () => setPurchased(item, true))}
          class="bg-background"
        >
          Marcar comprado
        </Button>
      {/if}
      {@render menu(item)}
    </div>
  </div>
{/snippet}

{#snippet changeText(change: number | null, currency: string)}
  {#if change === null}
    <span class="text-subtle">—<span class="max-xl:hidden">{" Sin cambio"}</span></span>
  {:else}
    <!-- Que suba no es una alerta: solo bajar lleva color -->
    <span class="tabular-nums {change < 0 ? 'text-success' : 'text-muted-foreground'}">
      {change < 0 ? "↓" : "↑"} {formatMoney(Math.abs(change), currency)}
    </span>
  {/if}
{/snippet}

{#snippet menu(item: WishlistItemDTO)}
  <div class="relative z-10 shrink-0 max-xl:hidden">
    <DropdownMenu.Root>
      <DropdownMenu.Trigger>
        {#snippet child({ props })}
          <Button
            {...props}
            variant="ghost"
            size="icon"
            class="h-10 w-10 text-muted-foreground"
            disabled={pending !== null}
            aria-label="Opciones de {item.name}"
          >
            {#if pending === item.id}<Loader2 class="h-4 w-4 animate-spin" />{:else}<MoreHorizontal class="h-4 w-4" />{/if}
          </Button>
        {/snippet}
      </DropdownMenu.Trigger>
      <DropdownMenuContent align="end" class="w-52">
        {#if item.url}
          <DropdownMenuItem onSelect={() => window.open(item.url!, "_blank", "noopener,noreferrer")}>
            <ExternalLink class="h-4 w-4" />Abrir en {storeLabel(item.url)}
          </DropdownMenuItem>
        {/if}
        <DropdownMenuItem onSelect={() => onEdit(item)}><SquarePen class="h-4 w-4" />Editar</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => run(item, () => setPurchased(item, !item.purchased))}>
          {#if item.purchased}<Undo2 class="h-4 w-4" />Devolver a la lista{:else}<ShoppingBag class="h-4 w-4" />Marcar comprado{/if}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => run(item, () => removeItem(item))}
          class="text-destructive data-[highlighted]:text-destructive"
        >
          <Trash2 class="h-4 w-4" />Eliminar
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu.Root>
  </div>
{/snippet}

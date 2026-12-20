import type { WishlistItemDTO } from "@finanzas/api/lib/queries/wishlist";
import { reachedTarget } from "@finanzas/shared/wishlist";

/** Por comprar (los que llegaron a su precio, primero) y comprados (lo más reciente primero) */
export function splitWishlist(items: WishlistItemDTO[]): { pending: WishlistItemDTO[]; purchased: WishlistItemDTO[] } {
  const atTarget = (i: WishlistItemDTO) => (reachedTarget(i.price, i.targetPrice) ? 0 : 1);
  const pending = items.filter((i) => !i.purchased);
  return {
    // sort es estable: dentro de cada grupo se queda el orden de la API
    pending: [...pending].sort((a, b) => atTarget(a) - atTarget(b)),
    purchased: items
      .filter((i) => i.purchased)
      .sort((a, b) => Date.parse(b.purchasedAt ?? "") - Date.parse(a.purchasedAt ?? "")),
  };
}

/** Cuánto cambió contra el precio anterior; null si no hay con qué comparar o no cambió */
export function priceChange(item: Pick<WishlistItemDTO, "price" | "previousPrice">): number | null {
  return item.previousPrice === null || item.previousPrice === item.price ? null : item.price - item.previousPrice;
}

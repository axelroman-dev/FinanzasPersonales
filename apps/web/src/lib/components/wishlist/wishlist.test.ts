import { describe, expect, it } from "vitest";
import type { WishlistItemDTO } from "@finanzas/api/lib/queries/wishlist";
import { priceChange, splitWishlist } from "./wishlist.ts";

const item = (id: string, data: Partial<WishlistItemDTO> = {}): WishlistItemDTO => ({
  id,
  name: id,
  url: null,
  price: 100,
  currency: "MXN",
  previousPrice: null,
  targetPrice: null,
  priceUpdatedAt: "2026-12-01T12:00:00.000Z",
  purchased: false,
  purchasedAt: null,
  ...data,
});

describe("splitWishlist", () => {
  it("los que llegaron a su precio van primero; los comprados, del más reciente", () => {
    const { pending, purchased } = splitWishlist([
      item("kindle", { targetPrice: 80 }),
      item("tenis", { targetPrice: 120 }),
      item("mochila", { purchased: true, purchasedAt: "2026-12-02T12:00:00.000Z" }),
      item("libro", { purchased: true, purchasedAt: "2026-12-10T12:00:00.000Z" }),
      item("silla"),
    ]);
    expect(pending.map((i) => i.id)).toEqual(["tenis", "kindle", "silla"]);
    expect(purchased.map((i) => i.id)).toEqual(["libro", "mochila"]);
  });
});

describe("priceChange", () => {
  it("la diferencia contra el anterior", () => {
    expect(priceChange({ price: 2599, previousPrice: 3299 })).toBe(-700);
    expect(priceChange({ price: 100, previousPrice: 100 })).toBeNull();
    expect(priceChange({ price: 100, previousPrice: null })).toBeNull();
  });
});

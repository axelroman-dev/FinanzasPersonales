import type { SessionUser } from "@finanzas/api/lib/auth";
import { prisma } from "@finanzas/api/lib/db";
import { getConverter } from "@finanzas/api/lib/exchange-rates";
import { ratesInfo } from "@finanzas/shared/converter";
import { summarizeWishlist } from "@finanzas/shared/wishlist";

export type WishlistItemDTO = {
  id: string;
  name: string;
  url: string | null;
  price: number;
  currency: string;
  previousPrice: number | null;
  targetPrice: number | null;
  priceUpdatedAt: string;
  purchased: boolean;
  /** Cuándo se marcó comprado */
  purchasedAt: string | null;
};

/** Productos (los más nuevos primero) y el total de lo pendiente en la moneda principal */
export async function getWishlist(user: SessionUser) {
  const rows = await prisma.wishlistItem.findMany({
    where: { userId: user.id },
    orderBy: [{ createdAt: "desc" }],
  });
  const items: WishlistItemDTO[] = rows.map((r) => ({
    id: r.id,
    name: r.name,
    url: r.url,
    price: Number(r.price),
    currency: r.currency,
    previousPrice: r.previousPrice === null ? null : Number(r.previousPrice),
    targetPrice: r.targetPrice === null ? null : Number(r.targetPrice),
    priceUpdatedAt: r.priceUpdatedAt.toISOString(),
    purchased: r.purchasedAt !== null,
    purchasedAt: r.purchasedAt?.toISOString() ?? null,
  }));

  const converter = await getConverter(user.id, user, [
    ...new Set(items.filter((i) => !i.purchased).map((i) => i.currency)),
  ]);
  const summary = summarizeWishlist(items, (amount, currency) =>
    converter.toBase(amount, currency)
  );
  return { items, summary, rates: ratesInfo(converter) };
}

export type WishlistDTO = Awaited<ReturnType<typeof getWishlist>>;

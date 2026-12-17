import { Hono } from "hono";
import { z } from "zod";
import { prisma } from "@finanzas/api/lib/db";
import { allowedCurrencies } from "@finanzas/shared/currencies";
import { normalizeUrl } from "@finanzas/shared/wishlist";
import { getWishlist } from "@finanzas/api/lib/queries/wishlist";
import type { AppEnv } from "../env";
import { requireUser } from "../middleware/session";
import { jsonBody } from "../validate";

const createSchema = z.object({
  name: z.string().trim().min(1).max(200),
  // Vacío = sin link
  url: z.string().max(2000).nullable().optional(),
  price: z.number().positive(),
  currency: z.string().length(3),
  targetPrice: z.number().positive().nullable().optional(),
});

const updateSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  url: z.string().max(2000).nullable().optional(),
  price: z.number().positive().optional(),
  currency: z.string().length(3).optional(),
  targetPrice: z.number().positive().nullable().optional(),
  purchased: z.boolean().optional(),
});

const INVALID_URL = { error: "El link no es válido" };

/** El link normalizado, null si viene vacío, o false si no es válido */
function parseUrl(value: string | null | undefined): string | null | false {
  const raw = value?.trim() || null;
  if (!raw) return null;
  return normalizeUrl(raw) ?? false;
}

function currencyNotAllowed(currency: string) {
  return { error: `Agrega ${currency} a tus monedas en Mi perfil para usarla` };
}

export const wishlist = new Hono<AppEnv>()
  .use(requireUser)

  .get("/", async (c) => c.json(await getWishlist(c.var.user)))

  .post("/", jsonBody(createSchema), async (c) => {
    const user = c.var.user;
    const { name, price, currency, targetPrice, url: rawUrl } = c.req.valid("json");
    try {
      const url = parseUrl(rawUrl);
      if (url === false) return c.json(INVALID_URL, 400);
      if (!allowedCurrencies(user).includes(currency)) {
        return c.json(currencyNotAllowed(currency), 400);
      }

      const item = await prisma.wishlistItem.create({
        data: { userId: user.id, name, url, price, currency, targetPrice: targetPrice ?? null },
      });
      return c.json(item, 201);
    } catch (error) {
      console.error("Create wishlist item error:", error);
      return c.json({ error: "Error al crear" }, 500);
    }
  })

  .patch("/:id", jsonBody(updateSchema), async (c) => {
    const user = c.var.user;
    const data = c.req.valid("json");
    try {
      const existing = await prisma.wishlistItem.findFirst({
        where: { id: c.req.param("id"), userId: user.id },
      });
      if (!existing) return c.json({ error: "No encontrado" }, 404);
      const { name, price, currency, targetPrice, purchased } = data;

      let url: string | null | undefined;
      if (data.url !== undefined) {
        const parsed = parseUrl(data.url);
        if (parsed === false) return c.json(INVALID_URL, 400);
        url = parsed;
      }
      const currencyChanged = currency !== undefined && currency !== existing.currency;
      if (currencyChanged && !allowedCurrencies(user).includes(currency)) {
        return c.json(currencyNotAllowed(currency), 400);
      }

      // Precio nuevo (o en otra moneda): el actual pasa a ser el anterior. En
      // otra moneda no se comparan, así que se descarta el anterior
      const priceChanged = price !== undefined && price !== Number(existing.price);
      const priceData = currencyChanged
        ? { previousPrice: null, priceUpdatedAt: new Date() }
        : priceChanged
          ? { previousPrice: existing.price, priceUpdatedAt: new Date() }
          : {};

      const item = await prisma.wishlistItem.update({
        where: { id: existing.id },
        data: {
          name,
          url,
          price,
          currency,
          targetPrice,
          ...priceData,
          ...(purchased !== undefined && {
            purchasedAt: purchased ? (existing.purchasedAt ?? new Date()) : null,
          }),
        },
      });
      return c.json(item);
    } catch (error) {
      console.error("Update wishlist item error:", error);
      return c.json({ error: "Error al guardar" }, 500);
    }
  })

  .delete("/:id", async (c) => {
    try {
      const { count } = await prisma.wishlistItem.deleteMany({
        where: { id: c.req.param("id"), userId: c.var.user.id },
      });
      if (count === 0) return c.json({ error: "No encontrado" }, 404);
      return c.json({ ok: true });
    } catch (error) {
      console.error("Delete wishlist item error:", error);
      return c.json({ error: "Error al eliminar" }, 500);
    }
  });

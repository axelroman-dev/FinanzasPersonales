import type { WishlistItemDTO } from "@finanzas/api/lib/queries/wishlist";
import { apiFetch } from "@finanzas/client/api/client";
import { alert, confirm } from "#lib/confirm.svelte.ts";

/** Pide el cambio y avisa si falla; true si se hizo */
async function send(path: string, init: RequestInit, title: string): Promise<boolean> {
  const res = await apiFetch(path, init).catch(() => null);
  if (res?.ok) return true;
  const data = await res?.json().catch(() => null);
  await alert({ title, description: data?.error ?? "Inténtalo de nuevo." });
  return false;
}

/** Marcar como comprado, o devolverlo a la lista */
export function setPurchased(item: WishlistItemDTO, purchased: boolean): Promise<boolean> {
  return send(
    `/api/wishlist/${item.id}`,
    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ purchased }) },
    "No se pudo guardar"
  );
}

/** Pregunta y elimina; true si se eliminó */
export async function removeItem(item: WishlistItemDTO): Promise<boolean> {
  const ok = await confirm({
    title: "¿Eliminar de la wishlist?",
    description: `"${item.name}" se quitará de tu wishlist.`,
    confirmLabel: "Eliminar",
    destructive: true,
  });
  return ok && send(`/api/wishlist/${item.id}`, { method: "DELETE" }, "No se pudo eliminar");
}

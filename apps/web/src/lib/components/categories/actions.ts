import type { CategoryNode } from "@finanzas/api/lib/categories";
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

export function setHidden(category: CategoryNode, hidden: boolean): Promise<boolean> {
  return send(
    `/api/categories/${category.id}`,
    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hidden }) },
    hidden ? "No se pudo ocultar" : "No se pudo mostrar"
  );
}

/**
 * Elimina una categoría o subcategoría. Con movimientos no se puede: en su
 * lugar se ofrece ocultarla. Devuelve qué pasó, o null si nada cambió.
 */
export async function removeCategory(category: CategoryNode): Promise<"deleted" | "hidden" | null> {
  if (category.usageCount > 0) {
    const title = `"${category.name}" tiene ${category.usageCount} ${category.usageCount === 1 ? "movimiento" : "movimientos"}`;
    const reason = "No se puede eliminar mientras los tenga. Muévelos a otra categoría o elimínalos antes.";
    if (category.hidden) {
      await alert({ title, description: reason });
      return null;
    }
    const hide = await confirm({
      title,
      description: `${reason} Si ya no la usas, ocúltala: no saldrá al registrar, y sus movimientos seguirán contando.`,
      confirmLabel: "Ocultar",
    });
    return hide && (await setHidden(category, true)) ? "hidden" : null;
  }

  const kind = category.parentId ? "subcategoría" : "categoría";
  const children = category.children.length;
  const also =
    children === 0 ? "" : children === 1 ? "También se eliminará su subcategoría. " : `También se eliminarán sus ${children} subcategorías. `;
  const ok = await confirm({
    title: `¿Eliminar la ${kind} "${category.name}"?`,
    description: `${also}Esta acción no se puede deshacer.`,
    confirmLabel: "Eliminar",
    destructive: true,
  });
  if (!ok) return null;
  return (await send(`/api/categories/${category.id}`, { method: "DELETE" }, "No se pudo eliminar")) ? "deleted" : null;
}

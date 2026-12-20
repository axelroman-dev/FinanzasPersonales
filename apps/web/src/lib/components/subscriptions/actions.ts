import type { SubscriptionDTO } from "@finanzas/api/lib/queries/subscriptions";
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

function patch(sub: SubscriptionDTO, body: object, title: string): Promise<boolean> {
  return send(
    `/api/subscriptions/${sub.id}`,
    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
    title
  );
}

/** Pausar o reactivar */
export function setActive(sub: SubscriptionDTO, isActive: boolean): Promise<boolean> {
  return patch(sub, { isActive }, isActive ? "No se pudo reactivar" : "No se pudo pausar");
}

/** Registrar el gasto de este mes, en la fecha de cobro que ya pasó */
export function chargeThisMonth(sub: SubscriptionDTO): Promise<boolean> {
  return patch(sub, { chargeThisMonth: true }, "No se pudo registrar el pago");
}

/** Pregunta y elimina; true si se eliminó */
export async function removeSubscription(sub: SubscriptionDTO): Promise<boolean> {
  const ok = await confirm({
    title: "¿Eliminar esta suscripción?",
    description: `"${sub.name}" dejará de contarse en tus pagos recurrentes. Los movimientos ya registrados se conservan.`,
    confirmLabel: "Eliminar",
    destructive: true,
  });
  return ok && send(`/api/subscriptions/${sub.id}`, { method: "DELETE" }, "No se pudo eliminar");
}

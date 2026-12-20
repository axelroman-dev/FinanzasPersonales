import type { SubscriptionDTO } from "@finanzas/api/lib/queries/subscriptions";

type Schedule = Pick<SubscriptionDTO, "frequency" | "billingDay" | "billingMonth">;
type Grouped = Pick<SubscriptionDTO, "isActive" | "monthStatus" | "nextChargeAt">;

export const FREQUENCY_LABEL: Record<SubscriptionDTO["frequency"], string> = { MONTHLY: "Mensual", YEARLY: "Anual" };

/** "Mensual, día 9" o "Anual, 9 de marzo" */
export function scheduleLabel({ frequency, billingDay, billingMonth }: Schedule): string {
  if (frequency === "MONTHLY") return `Mensual, día ${billingDay}`;
  const month = new Date(2000, (billingMonth ?? 1) - 1, 1).toLocaleDateString("es-MX", { month: "long" });
  return `Anual, ${billingDay} de ${month}`;
}

/** "22 dic", o "14 mar 2027" si no es de este año */
export function chargeDate(date: string, now = new Date()): string {
  const d = new Date(date);
  return d.toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    ...(d.getFullYear() !== now.getFullYear() && { year: "numeric" }),
  });
}

/** Días de calendario hasta la fecha; negativo si ya pasó */
export function daysUntil(date: string, now = new Date()): number {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return (day(new Date(date)) - day(now)) / 86_400_000;
}

/** Por cobrar este mes, pagadas y las demás; cada grupo por fecha, con las pausadas al final */
export function groupSubscriptions<T extends Grouped>(list: T[]): { pending: T[]; paid: T[]; other: T[] } {
  const time = (s: T) => (s.nextChargeAt ? Date.parse(s.nextChargeAt) : Infinity);
  // Dos pausadas no tienen fecha: sin el ||, Infinity - Infinity es NaN
  const sorted = [...list].sort((a, b) => time(a) - time(b) || 0);
  return {
    pending: sorted.filter((s) => s.monthStatus === "PENDING"),
    paid: sorted.filter((s) => s.monthStatus === "PAID"),
    other: sorted.filter((s) => s.monthStatus === null),
  };
}

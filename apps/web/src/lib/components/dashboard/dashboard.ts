import type { DashboardDTO } from "@finanzas/api/lib/queries/dashboard";

type CreditEvent = DashboardDTO["events"][number];

/** Una tarjeta con su próximo corte y su próximo pago */
export type CardDates = {
  accountId: string;
  name: string;
  balance: number;
  currency: string;
  cutoff?: CreditEvent;
  payment?: CreditEvent;
};

/** Junta los eventos (ya ordenados por fecha) de cada tarjeta, en ese orden */
export function groupByCard(events: CreditEvent[]): CardDates[] {
  const cards = new Map<string, CardDates>();
  for (const event of events) {
    const card = cards.get(event.accountId) ?? {
      accountId: event.accountId,
      name: event.accountName,
      balance: event.balance,
      currency: event.currency,
    };
    card[event.type] ??= event;
    cards.set(event.accountId, card);
  }
  return [...cards.values()];
}

/** "18 dic" */
export function dayAndMonth(date: Date | string): string {
  return new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short" }).format(new Date(date));
}

export function daysText(days: number): string {
  return days === 0 ? "hoy" : days === 1 ? "mañana" : `en ${days} días`;
}

const SOON_DAYS = 3;

/**
 * Lo que se dice de una tarjeta: primero lo que toca antes. `soon` si es en
 * tres días o menos; un pago sin deuda no urge.
 */
export function describeCard(card: CardDates): { next: string; other: string | null; soon: boolean; paymentNext: boolean } {
  const { cutoff, payment } = card;
  const paymentNext = !!payment && (!cutoff || payment.daysUntil <= cutoff.daysUntil);
  const first = paymentNext ? payment : cutoff!;
  const second = paymentNext ? cutoff : payment;
  const label = (e: CreditEvent) => `${e.type === "cutoff" ? "Corte" : "Pago límite"} ${dayAndMonth(e.date)}`;
  return {
    next: `${label(first)} · ${daysText(first.daysUntil)}`,
    other: second ? label(second) : null,
    soon: first.daysUntil <= SOON_DAYS && (!paymentNext || card.balance > 0),
    paymentNext,
  };
}

/** Cambio en porcentaje contra el periodo anterior; null si no hay con qué comparar */
export function percentChange(current: number, previous: number): number | null {
  return previous > 0 ? ((current - previous) / previous) * 100 : null;
}

/**
 * Centros de las dos etiquetas de la gráfica, junto al final de cada línea
 * pero sin encimarse ni salirse de [min, max].
 */
export function spreadLabels(a: number, b: number, gap: number, min: number, max: number): [number, number] {
  const clamp = (v: number) => Math.min(Math.max(v, min), max);
  let upper = clamp(Math.min(a, b));
  let lower = Math.max(clamp(Math.max(a, b)), upper + gap);
  if (lower > max) {
    lower = max;
    upper = Math.min(upper, max - gap);
  }
  return a <= b ? [upper, lower] : [lower, upper];
}

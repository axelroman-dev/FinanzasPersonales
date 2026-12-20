import type { AccountDTO } from "@finanzas/api/lib/queries/accounts";
import { nextOccurrence } from "@finanzas/shared/credit-dates";
import type { CardDates } from "#lib/components/dashboard/dashboard.ts";

/** Próximo corte y pago de una tarjeta; null si no tiene ninguno capturado */
export function cardDates(account: AccountDTO, now: Date = new Date()): CardDates | null {
  if (!account.cutoffDay && !account.paymentDay) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const event = (type: "cutoff" | "payment", day: number | null) => {
    if (!day) return undefined;
    const date = nextOccurrence(day, now);
    return {
      accountId: account.id,
      accountName: account.name,
      type,
      date: date.toISOString(),
      // Redondeado: con cambio de horario un día no dura 24 horas
      daysUntil: Math.round((date.getTime() - today.getTime()) / 86_400_000),
      balance: account.balance,
      currency: account.currency,
    };
  };
  return {
    accountId: account.id,
    name: account.name,
    balance: account.balance,
    currency: account.currency,
    cutoff: event("cutoff", account.cutoffDay),
    payment: event("payment", account.paymentDay),
  };
}

/** Porcentaje usado del límite; null si la tarjeta no tiene límite */
export function creditUsage(account: AccountDTO): number | null {
  return account.creditLimit ? (account.balance / account.creditLimit) * 100 : null;
}

/** "A", "A y B", "A, B y C" */
export function joinNames(names: string[]): string {
  return new Intl.ListFormat("es", { type: "conjunction" }).format(names);
}

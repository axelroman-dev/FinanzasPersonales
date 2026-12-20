import { ArrowDownRight, ArrowLeftRight, ArrowUpRight, CreditCard, Minus } from "@lucide/svelte";
import type { TransactionRowDTO } from "@finanzas/api/lib/queries/transactions";

export type Tx = TransactionRowDTO;

/** Clave del día en hora local, p. ej. "2026-3-5" */
function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

/** Agrupa los movimientos (ya ordenados por fecha) por día */
export function groupByDay(transactions: Tx[]) {
  const days: { key: string; date: Date; items: Tx[] }[] = [];
  for (const tx of transactions) {
    const date = new Date(tx.date);
    const key = dayKey(date);
    const last = days[days.length - 1];
    if (last?.key === key) last.items.push(tx);
    else days.push({ key, date, items: [tx] });
  }
  return days;
}

/** "Hoy · sábado 19 dic", "Ayer · …" o "Viernes 13 nov" (con año si no es el actual) */
export function dayLabel(date: Date): string {
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  // Por separado: con año, Intl mete una coma tras el día de la semana
  const weekday = new Intl.DateTimeFormat("es-MX", { weekday: "long" }).format(date);
  const rest = new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() !== now.getFullYear() && { year: "numeric" }),
  }).format(date);
  if (dayKey(date) === dayKey(now)) return `Hoy · ${weekday} ${rest}`;
  if (dayKey(date) === dayKey(yesterday)) return `Ayer · ${weekday} ${rest}`;
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${rest}`;
}

/**
 * Ingresos menos gastos del día, por moneda. No cuenta transferencias, pagos
 * de tarjeta ni ajustes; de una compra a MSI cuenta la compra, no sus
 * mensualidades (si no, se contaría dos veces).
 */
export function dayNet(items: Tx[]): { currency: string; net: number }[] {
  const totals = new Map<string, number>();
  for (const tx of items) {
    if (tx.isAdjustment || tx.type === "TRANSFER" || tx.msiParentId) continue;
    totals.set(tx.currency, (totals.get(tx.currency) ?? 0) + (tx.type === "INCOME" ? tx.amount : -tx.amount));
  }
  return [...totals].map(([currency, net]) => ({ currency, net }));
}

/** "Comida › Súper", o qué es el movimiento si no lleva categoría del usuario */
export function categoryText(tx: Tx): string {
  if (tx.type === "TRANSFER") return tx.isCardPayment ? "Pago de tarjeta" : "Transferencia";
  return tx.categoryName ?? tx.category ?? "Sin categoría";
}

export function txVisuals(tx: Tx) {
  const Icon = tx.isInitialBalance
    ? Minus
    : tx.type === "INCOME"
      ? ArrowUpRight
      : tx.type === "EXPENSE"
        ? ArrowDownRight
        : tx.isCardPayment
          ? CreditCard
          : ArrowLeftRight;
  const color = tx.isInitialBalance
    ? "text-foreground"
    : tx.type === "INCOME"
      ? "text-success"
      : tx.type === "EXPENSE"
        ? // La mensualidad no suma: la compra ya se contó completa
          tx.msiParentId
          ? "text-muted-foreground"
          : "text-foreground"
        : "text-muted-foreground";
  const sign = tx.type === "INCOME" ? "+" : tx.type === "EXPENSE" ? "−" : "⇄ ";
  return { Icon, color, sign };
}

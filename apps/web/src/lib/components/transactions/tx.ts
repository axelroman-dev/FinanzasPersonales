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

/** "Hoy", "Ayer" o "Viernes 13 nov" (con año si no es el actual) */
export function dayLabel(date: Date): string {
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (dayKey(date) === dayKey(now)) return "Hoy";
  if (dayKey(date) === dayKey(yesterday)) return "Ayer";
  // Por separado: con año, Intl mete una coma tras el día de la semana
  const weekday = new Intl.DateTimeFormat("es-MX", { weekday: "long" }).format(date);
  const rest = new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() !== now.getFullYear() && { year: "numeric" }),
  }).format(date);
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${rest}`;
}

/**
 * Gastos e ingresos del día por moneda. No cuenta transferencias, pagos de
 * tarjeta ni ajustes; de una compra a MSI cuenta la compra, no sus
 * mensualidades (si no, se contaría dos veces).
 */
export function dayTotals(items: Tx[]) {
  const totals = new Map<string, { expense: number; income: number }>();
  for (const tx of items) {
    if (tx.isAdjustment || tx.type === "TRANSFER" || tx.msiParentId) continue;
    const t = totals.get(tx.currency) ?? { expense: 0, income: 0 };
    if (tx.type === "EXPENSE") t.expense += tx.amount;
    else t.income += tx.amount;
    totals.set(tx.currency, t);
  }
  return [...totals].map(([currency, t]) => ({ currency, ...t }));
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
        ? "text-foreground"
        : "text-muted-foreground";
  const sign = tx.type === "INCOME" ? "+" : tx.type === "EXPENSE" ? "−" : "";
  const label = tx.isAdjustment
    ? "Ajuste"
    : tx.type === "INCOME"
      ? "Ingreso"
      : tx.type === "EXPENSE"
        ? "Gasto"
        : tx.isCardPayment
          ? "Pago de tarjeta"
          : "Transferencia";
  return { Icon, color, sign, label };
}

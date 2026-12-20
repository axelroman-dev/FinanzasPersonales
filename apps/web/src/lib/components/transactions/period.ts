import { formatDay, parseDay } from "#lib/dates.ts";

/**
 * El periodo de la lista de Movimientos. Sin fechas en la URL es el mes en
 * curso; `?period=all` es todo, y `?from=&to=` un rango.
 */
export type Period = { kind: "month" | "range" | "all"; from?: string; to?: string; label: string };

/** Del primer al último día de un mes (`month` de 0 a 11; -1 es diciembre del año anterior) */
export function monthRange(year: number, month: number): { from: string; to: string } {
  return { from: formatDay(new Date(year, month, 1)), to: formatDay(new Date(year, month + 1, 0)) };
}

const part = (date: Date, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-MX", options).format(date);
const short = (date: Date) => `${date.getDate()} ${part(date, { month: "short" })}`;

function monthLabel(date: Date, now: Date): string {
  const name = part(date, { month: "long" });
  const label = name.charAt(0).toUpperCase() + name.slice(1);
  return date.getFullYear() === now.getFullYear() ? label : `${label} ${date.getFullYear()}`;
}

function rangeLabel(from: Date | undefined, to: Date | undefined): string {
  if (!from) return `Hasta el ${short(to!)} ${to!.getFullYear()}`;
  if (!to) return `Desde el ${short(from)} ${from.getFullYear()}`;
  const end = `${short(to)} ${to.getFullYear()}`;
  if (formatDay(from) === formatDay(to)) return end;
  if (from.getFullYear() !== to.getFullYear()) return `${short(from)} ${from.getFullYear()} – ${end}`;
  return from.getMonth() === to.getMonth() ? `${from.getDate()} – ${end}` : `${short(from)} – ${end}`;
}

export function readPeriod(range: { from?: string; to?: string }, all: boolean, now: Date = new Date()): Period {
  if (!range.from && !range.to) {
    if (all) return { kind: "all", label: "Todo" };
    return { kind: "month", ...monthRange(now.getFullYear(), now.getMonth()), label: monthLabel(now, now) };
  }
  const from = range.from ? parseDay(range.from) : undefined;
  const to = range.to ? parseDay(range.to) : undefined;
  if (from && to) {
    const month = monthRange(from.getFullYear(), from.getMonth());
    if (month.from === range.from && month.to === range.to) {
      return { kind: "month", ...month, label: monthLabel(from, now) };
    }
  }
  return { kind: "range", from: range.from, to: range.to, label: rangeLabel(from, to) };
}

/** El mes anterior a un periodo de un mes */
export function previousMonth(period: Period, now: Date = new Date()): Period {
  const from = parseDay(period.from!)!;
  return readPeriod(monthRange(from.getFullYear(), from.getMonth() - 1), false, now);
}

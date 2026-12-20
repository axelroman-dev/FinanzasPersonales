import { formatDay } from "#lib/dates.ts";

/** Rangos de fechas del reporte, como cadenas YYYY-MM-DD locales (sin UTC) */

export const PRESETS = [
  { label: "Este mes", months: 1 },
  { label: "3 meses", months: 3 },
  { label: "6 meses", months: 6 },
  { label: "12 meses", months: 12 },
] as const;

/** Los últimos `months` meses completos: del día 1 de hace (months-1) meses al fin de este */
export function monthsRange(months: number, now = new Date()): { from: string; to: string } {
  return {
    from: formatDay(new Date(now.getFullYear(), now.getMonth() - months + 1, 1)),
    to: formatDay(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
  };
}

/** Meses del preset que coincide con el rango, o null si es personalizado */
export function activePreset(from: string, to: string, now = new Date()): number | null {
  for (const { months } of PRESETS) {
    const r = monthsRange(months, now);
    if (from === r.from && to === r.to) return months;
  }
  return null;
}

/** Más partes ya no se distinguen en la dona */
export const MAX_SLICES = 6;

/** Las categorías que se muestran solas y las que se juntan en «Resto» */
export function splitTop<T>(items: T[]): { top: T[]; rest: T[] } {
  if (items.length <= MAX_SLICES) return { top: items, rest: [] };
  return { top: items.slice(0, MAX_SLICES - 1), rest: items.slice(MAX_SLICES - 1) };
}

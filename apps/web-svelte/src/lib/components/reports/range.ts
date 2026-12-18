/** Rangos de fechas del reporte, como cadenas YYYY-MM-DD locales (sin UTC) */

export const PRESETS = [
  { label: "Este mes", months: 1 },
  { label: "3 meses", months: 3 },
  { label: "6 meses", months: 6 },
  { label: "12 meses", months: 12 },
] as const;

export function formatLocalDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/** Los últimos `months` meses completos: del día 1 de hace (months-1) meses al fin de este */
export function monthsRange(months: number, now = new Date()): { from: string; to: string } {
  return {
    from: formatLocalDate(new Date(now.getFullYear(), now.getMonth() - months + 1, 1)),
    to: formatLocalDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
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

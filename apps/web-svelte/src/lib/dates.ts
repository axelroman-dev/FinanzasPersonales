/** Fechas como en los <input type="date"> y "datetime-local": en hora local, no UTC */

export const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DD" → Date local */
export function parseDay(value: string): Date | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : undefined;
}

export function formatDay(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "YYYY-MM-DDTHH:mm" → fecha y hora locales (o ahora si no es válido) */
export function parseDateTime(value: string): Date {
  const day = parseDay(value) ?? new Date();
  const [, hh = "00", mm = "00"] = /T(\d{2}):(\d{2})/.exec(value) ?? [];
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), Number(hh), Number(mm));
}

export function formatDateTime(d: Date): string {
  return `${formatDay(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

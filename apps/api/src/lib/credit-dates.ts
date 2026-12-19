/**
 * La próxima vez que cae un día del mes (corte o pago de una tarjeta), a las
 * 00:00 locales. Si hoy es ese día, la del mes siguiente. Si el mes no tiene
 * ese día (31 en febrero), el último.
 */
export function nextOccurrence(day: number, now: Date = new Date()): Date {
  const year = now.getFullYear();
  // Puede ser 12 (enero del año siguiente): Date lo resuelve
  const month = now.getMonth() + (now.getDate() >= day ? 1 : 0);
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, lastDay));
}

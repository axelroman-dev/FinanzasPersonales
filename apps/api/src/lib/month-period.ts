/**
 * Los mismos días del mes anterior, para comparar lo que va del mes: el 19 de
 * diciembre, del 1 al 19 de noviembre. Si el mes anterior es más corto, hasta
 * su último día.
 */
export function samePeriodLastMonth(now: Date = new Date()): { from: Date; to: Date } {
  const year = now.getFullYear();
  const month = now.getMonth() - 1; // -1 en enero: Date lo resuelve
  const lastDay = new Date(year, month + 1, 0).getDate();
  return {
    from: new Date(year, month, 1),
    to: new Date(year, month, Math.min(now.getDate(), lastDay), 23, 59, 59, 999),
  };
}

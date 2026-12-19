/**
 * Un monto partido para pintarlo: el signo menos tipográfico (−) y los
 * centavos aparte, que en el diseño van más tenues.
 * `sign`: "auto" solo marca los negativos; "always" también pone +.
 */
export function moneyParts(value: number, currency: string, sign: "auto" | "always" = "auto") {
  const parts = new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).formatToParts(Math.abs(value));
  const decimal = parts.findIndex((p) => p.type === "decimal");
  const text = (list: typeof parts) => list.map((p) => p.value).join("");
  // Menos de medio centavo es cero: sin signo
  const isZero = Math.abs(value) < 0.005;
  const prefix = isZero ? "" : value < 0 ? "−" : sign === "always" ? "+" : "";
  return { whole: prefix + text(parts.slice(0, decimal)), cents: text(parts.slice(decimal)) };
}

export function formatMoney(value: number, currency: string, sign: "auto" | "always" = "auto"): string {
  const { whole, cents } = moneyParts(value, currency, sign);
  return whole + cents;
}

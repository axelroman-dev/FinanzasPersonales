type Schedule = {
  frequency: "MONTHLY" | "YEARLY";
  billingDay: number;
  /** 1-12, solo en las anuales */
  billingMonth: number | null;
};

/**
 * El cobro de este mes si su día ya pasó, a mediodía; null si es hoy, aún no
 * llega o este mes no toca. Si el mes no tiene ese día, es el último.
 */
export function pastChargeThisMonth(s: Schedule, now: Date = new Date()): Date | null {
  if (s.frequency === "YEARLY" && s.billingMonth !== now.getMonth() + 1) return null;
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const day = Math.min(s.billingDay, lastDay);
  return day < now.getDate() ? new Date(now.getFullYear(), now.getMonth(), day, 12) : null;
}

import { describe, expect, it } from "vitest";
import type { AccountDTO } from "@finanzas/api/lib/queries/accounts";
import { describeCard } from "#lib/components/dashboard/dashboard.ts";
import { cardDates, creditUsage } from "./accounts.ts";

const card: AccountDTO = {
  id: "a",
  name: "Amex",
  type: "CREDIT",
  balance: 2000,
  currency: "MXN",
  includeInBalance: true,
  creditLimit: 10000,
  cutoffDay: 18,
  paymentDay: 7,
  currencyLocked: false,
  msiPending: 0,
  archivedAt: null,
};
const now = new Date(2026, 11, 17, 20);

describe("cardDates", () => {
  it("el próximo corte y pago, contando días completos", () => {
    const dates = cardDates(card, now)!;
    expect(dates.cutoff?.daysUntil).toBe(1);
    expect(dates.payment?.daysUntil).toBe(21);
    expect(describeCard(dates)).toMatchObject({ next: "Corte 18 dic · mañana", other: "Pago límite 7 ene", soon: true });
  });

  it("sin días capturados no hay fechas", () => {
    expect(cardDates({ ...card, cutoffDay: null, paymentDay: null }, now)).toBeNull();
  });
});

describe("creditUsage", () => {
  it("sin límite no hay porcentaje", () => {
    expect(creditUsage(card)).toBe(20);
    expect(creditUsage({ ...card, creditLimit: null })).toBeNull();
  });
});

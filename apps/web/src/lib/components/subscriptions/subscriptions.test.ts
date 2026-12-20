import { describe, expect, it } from "vitest";
import { chargeDate, daysUntil, groupSubscriptions, scheduleLabel } from "./subscriptions.ts";

const now = new Date(2026, 11, 20, 23, 30);
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).toISOString();

describe("fechas de cobro", () => {
  it("cuándo se cobra", () => {
    expect(scheduleLabel({ frequency: "MONTHLY", billingDay: 9, billingMonth: null })).toBe("Mensual, día 9");
    expect(scheduleLabel({ frequency: "YEARLY", billingDay: 9, billingMonth: 3 })).toBe("Anual, 9 de marzo");
  });

  it("el año solo si no es este", () => {
    expect(chargeDate(at(2026, 12, 22), now)).not.toContain("2026");
    expect(chargeDate(at(2027, 3, 14), now)).toContain("2027");
  });

  it("cuenta días de calendario, no de 24 horas", () => {
    expect(daysUntil(at(2026, 12, 20), now)).toBe(0);
    expect(daysUntil(at(2026, 12, 21), now)).toBe(1);
    expect(daysUntil(at(2026, 12, 18), now)).toBe(-2);
  });
});

describe("groupSubscriptions", () => {
  it("separa por estado, por fecha y con las pausadas al final", () => {
    const sub = (id: string, monthStatus: "PAID" | "PENDING" | null, nextChargeAt: string | null) => ({
      id,
      monthStatus,
      nextChargeAt,
      isActive: nextChargeAt !== null,
    });
    const groups = groupSubscriptions([
      sub("pausada", null, null),
      sub("pausada2", null, null),
      sub("anual", null, at(2027, 3, 14)),
      sub("gym", "PENDING", at(2026, 12, 28)),
      sub("netflix", "PENDING", at(2026, 12, 22)),
      sub("icloud", "PAID", at(2027, 1, 3)),
    ]);
    const ids = (list: { id: string }[]) => list.map((s) => s.id);
    expect(ids(groups.pending)).toEqual(["netflix", "gym"]);
    expect(ids(groups.paid)).toEqual(["icloud"]);
    expect(ids(groups.other)).toEqual(["anual", "pausada", "pausada2"]);
  });
});

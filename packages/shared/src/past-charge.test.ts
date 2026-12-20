import { describe, expect, it } from "vitest";
import { pastChargeThisMonth } from "./past-charge";

const now = new Date(2026, 11, 20, 9);
const monthly = (billingDay: number) => ({ frequency: "MONTHLY" as const, billingDay, billingMonth: null });

describe("pastChargeThisMonth", () => {
  it("la fecha de este mes solo si ya pasó", () => {
    expect(pastChargeThisMonth(monthly(12), now)).toEqual(new Date(2026, 11, 12, 12));
    expect(pastChargeThisMonth(monthly(20), now)).toBeNull();
    expect(pastChargeThisMonth(monthly(28), now)).toBeNull();
  });

  it("una anual, solo en su mes", () => {
    const yearly = { frequency: "YEARLY" as const, billingDay: 12 };
    expect(pastChargeThisMonth({ ...yearly, billingMonth: 12 }, now)).toEqual(new Date(2026, 11, 12, 12));
    expect(pastChargeThisMonth({ ...yearly, billingMonth: 11 }, now)).toBeNull();
  });

  it("el día 31 en un mes corto es el último, que no ha pasado", () => {
    expect(pastChargeThisMonth(monthly(31), new Date(2027, 1, 28, 9))).toBeNull();
  });
});

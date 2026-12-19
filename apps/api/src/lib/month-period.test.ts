import { describe, expect, it } from "vitest";
import { samePeriodLastMonth } from "./month-period";

describe("samePeriodLastMonth", () => {
  it("del día 1 al mismo día del mes anterior", () => {
    expect(samePeriodLastMonth(new Date(2026, 11, 19, 8))).toEqual({
      from: new Date(2026, 10, 1),
      to: new Date(2026, 10, 19, 23, 59, 59, 999),
    });
  });

  it("en enero, diciembre del año anterior", () => {
    expect(samePeriodLastMonth(new Date(2027, 0, 5)).from).toEqual(new Date(2026, 11, 1));
  });

  it("si el mes anterior es más corto, hasta su último día", () => {
    expect(samePeriodLastMonth(new Date(2026, 2, 31)).to).toEqual(new Date(2026, 1, 28, 23, 59, 59, 999));
  });
});

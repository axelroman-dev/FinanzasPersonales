import { describe, expect, it } from "vitest";
import { activePreset, monthsRange, splitTop } from "./range.ts";

const now = new Date(2027, 1, 10);

describe("monthsRange", () => {
  it("meses completos, también de un año a otro", () => {
    expect(monthsRange(1, now)).toEqual({ from: "2027-02-01", to: "2027-02-28" });
    expect(monthsRange(3, now)).toEqual({ from: "2026-12-01", to: "2027-02-28" });
  });

  it("activePreset reconoce el atajo; otro rango es personalizado", () => {
    expect(activePreset("2026-12-01", "2027-02-28", now)).toBe(3);
    expect(activePreset("2026-12-02", "2027-02-28", now)).toBeNull();
  });
});

describe("splitTop", () => {
  it("con seis caben todas; con más, cinco y el resto", () => {
    expect(splitTop([1, 2, 3, 4, 5, 6])).toEqual({ top: [1, 2, 3, 4, 5, 6], rest: [] });
    expect(splitTop([1, 2, 3, 4, 5, 6, 7])).toEqual({ top: [1, 2, 3, 4, 5], rest: [6, 7] });
  });
});

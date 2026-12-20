import { describe, expect, it } from "vitest";
import { nextOccurrence } from "./credit-dates";

describe("nextOccurrence", () => {
  it("este mes si el día no ha llegado", () => {
    expect(nextOccurrence(18, new Date(2026, 11, 5, 9))).toEqual(new Date(2026, 11, 18));
  });

  it("de diciembre pasa a enero del año siguiente", () => {
    expect(nextOccurrence(18, new Date(2026, 11, 19))).toEqual(new Date(2027, 0, 18));
    expect(nextOccurrence(7, new Date(2026, 11, 19))).toEqual(new Date(2027, 0, 7));
  });

  it("si hoy es el día, hoy durante todo el día", () => {
    expect(nextOccurrence(18, new Date(2026, 5, 18, 23))).toEqual(new Date(2026, 5, 18));
    expect(nextOccurrence(18, new Date(2026, 5, 19))).toEqual(new Date(2026, 6, 18));
  });

  it("usa el último día cuando el mes es más corto", () => {
    expect(nextOccurrence(31, new Date(2027, 1, 10))).toEqual(new Date(2027, 1, 28));
    expect(nextOccurrence(31, new Date(2027, 1, 28))).toEqual(new Date(2027, 1, 28));
    expect(nextOccurrence(31, new Date(2027, 3, 10))).toEqual(new Date(2027, 3, 30));
  });
});

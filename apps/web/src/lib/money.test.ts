import { describe, expect, it } from "vitest";
import { formatMoney, moneyParts } from "./money.ts";

describe("moneyParts", () => {
  it("separa los centavos", () => {
    expect(moneyParts(199505.95, "MXN")).toEqual({ whole: "$199,505", cents: ".95" });
  });

  it("usa el signo menos tipográfico y + solo si se pide", () => {
    expect(formatMoney(-1234.5, "MXN")).toBe("−$1,234.50");
    expect(formatMoney(10, "MXN")).toBe("$10.00");
    expect(formatMoney(10, "MXN", "always")).toBe("+$10.00");
  });

  it("el cero no lleva signo", () => {
    expect(formatMoney(-0, "MXN", "always")).toBe("$0.00");
    expect(formatMoney(-0.001, "MXN")).toBe("$0.00");
  });
});

import { describe, expect, it } from "vitest";
import { fromSnapshot, makeConverter, toSnapshot } from "./converter";

describe("toSnapshot / fromSnapshot", () => {
  it("sobrevive a JSON y convierte igual", () => {
    const at = new Date("2026-11-20T12:00:00Z");
    const original = makeConverter("MXN", [{ quote: "USD", rate: 0.05, fetchedAt: at }], "BCE");
    const json = JSON.parse(JSON.stringify(toSnapshot(original)));
    const copy = fromSnapshot(json);

    expect(copy.base).toBe("MXN");
    expect(copy.provider).toBe("BCE");
    expect(copy.toBase(10, "USD")).toBeCloseTo(200);
    expect(copy.fetchedAt).toEqual(at);
    expect(copy.rate("USD", "MXN")).toBeCloseTo(20);
  });

  it("empieza sin monedas faltantes aunque el original ya tenga", () => {
    const original = makeConverter("MXN", []);
    original.toBase(1, "EUR");
    const copy = fromSnapshot(toSnapshot(original));
    expect(copy.missing.size).toBe(0);
    copy.toBase(1, "EUR");
    expect([...copy.missing]).toEqual(["EUR"]);
  });
});

import { describe, expect, it } from "vitest";
import { describeCard, groupByCard, percentChange, spreadLabels } from "./dashboard.ts";

const event = (type: "cutoff" | "payment", day: number, daysUntil: number, accountId = "a", balance = 100) => ({
  accountId,
  accountName: `Tarjeta ${accountId}`,
  type,
  date: new Date(2026, 11, day).toISOString(),
  daysUntil,
  balance,
  currency: "MXN",
});

describe("groupByCard", () => {
  it("una entrada por tarjeta, en el orden de su evento más próximo", () => {
    const cards = groupByCard([event("cutoff", 20, 1, "b"), event("payment", 22, 3, "a"), event("payment", 28, 9, "b")]);
    expect(cards.map((c) => c.accountId)).toEqual(["b", "a"]);
    expect(cards[0].payment?.daysUntil).toBe(9);
  });
});

describe("describeCard", () => {
  it("primero lo que toca antes", () => {
    const [card] = groupByCard([event("cutoff", 20, 1), event("payment", 28, 9)]);
    expect(describeCard(card)).toEqual({
      next: "Corte 20 dic · mañana",
      other: "Pago límite 28 dic",
      soon: true,
      paymentNext: false,
    });
  });

  it("avisa el mismo día", () => {
    expect(describeCard(groupByCard([event("payment", 19, 0)])[0])).toMatchObject({ next: "Pago límite 19 dic · hoy", soon: true });
  });

  it("un pago próximo sin deuda no urge", () => {
    expect(describeCard(groupByCard([event("payment", 21, 2)])[0])).toMatchObject({ soon: true, other: null });
    expect(describeCard(groupByCard([event("payment", 21, 2, "a", 0)])[0]).soon).toBe(false);
  });
});

describe("percentChange", () => {
  it("null si antes no hubo nada", () => {
    expect(percentChange(110, 100)).toBeCloseTo(10);
    expect(percentChange(110, 0)).toBeNull();
  });
});

describe("spreadLabels", () => {
  it("deja las que no se enciman y separa las demás sin salirse", () => {
    expect(spreadLabels(40, 120, 36, 20, 180)).toEqual([40, 120]);
    expect(spreadLabels(100, 90, 36, 20, 180)).toEqual([126, 90]);
    expect(spreadLabels(180, 180, 36, 20, 180)).toEqual([144, 180]);
  });
});

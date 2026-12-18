import { describe, expect, it } from "vitest";
import { niceTicks } from "./nice-ticks.ts";

// Los valores esperados salen de getNiceTickValues([0, max], 5, true) de
// recharts-scale: las gráficas deben marcar el eje igual que en apps/web
describe("niceTicks", () => {
  it.each([
    [0, [0, 1, 2, 3, 4]],
    [7, [0, 2, 4, 6, 8]],
    [250, [0, 65, 130, 195, 260]],
    [1234.56, [0, 350, 700, 1050, 1400]],
    [15000, [0, 4000, 8000, 12000, 16000]],
    [23750, [0, 6000, 12000, 18000, 24000]],
    [99999, [0, 25000, 50000, 75000, 100000]],
  ])("de 0 a %d", (max, expected) => {
    expect(niceTicks(0, max)).toEqual(expected);
  });
});

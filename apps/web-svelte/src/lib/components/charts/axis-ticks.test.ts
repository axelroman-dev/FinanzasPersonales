import { describe, expect, it } from "vitest";
import { preserveEndTicks } from "./axis-ticks.ts";

// Casos comparados con getTicks de recharts (interval «preserveEnd»)
describe("preserveEndTicks", () => {
  it("en el eje Y baja la marca de arriba para que su texto quepa", () => {
    const ticks = [0, 4000, 8000, 12000, 16000].map((value, i) => ({ value, coordinate: 207 - 50.5 * i }));
    const shown = preserveEndTicks(ticks, () => 18, { start: 0, end: 260 });
    expect(shown.map((t) => [t.value, t.tickCoord])).toEqual([
      [0, 207],
      [4000, 156.5],
      [8000, 106],
      [12000, 55.5],
      [16000, 9],
    ]);
  });

  it("en el eje X salta las que se enciman y conserva la última", () => {
    const ticks = Array.from({ length: 10 }, (_, i) => ({ value: i + 1, coordinate: 70 + 10 * i }));
    const shown = preserveEndTicks(ticks, (t) => (t.value < 10 ? 7 : 14), { start: 0, end: 300 });
    expect(shown.map((t) => t.value)).toEqual([2, 4, 6, 8, 10]);
  });
});

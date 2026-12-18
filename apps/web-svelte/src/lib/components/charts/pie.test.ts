import { describe, expect, it } from "vitest";
import { deltaAngle, pieAngles, polarToCartesian, sectorPath } from "./pie.ts";

describe("pieAngles", () => {
  it("reparte el giro en proporción, en sentido horario desde arriba", () => {
    const [a, b] = pieAngles([1, 3], 90, -270);
    expect(a.startAngle).toBe(90);
    expect(a.endAngle).toBeCloseTo(90 - 359.999 / 4);
    expect(b.endAngle).toBeCloseTo(90 - 359.999);
    expect(a.midAngle).toBeCloseTo((a.startAngle + a.endAngle) / 2);
  });

  it("sin total no dibuja nada", () => {
    expect(pieAngles([0, 0], 90, -270).every((s) => s.startAngle === s.endAngle)).toBe(true);
  });
});

describe("sectorPath", () => {
  it("un giro completo se queda en 359.999° y usa el arco largo", () => {
    expect(deltaAngle(90, -270)).toBe(-359.999);
    const d = sectorPath(100, 100, 50, 80, 90, -269.999);
    expect(d).toMatch(/^M 100,20 A 80,80,0,1,1,/);
    expect(d).toMatch(/A 50,50,0,1,0,100,50 Z$/);
  });

  it("arriba está a 90°", () => {
    const p = polarToCartesian(0, 0, 10, 90);
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(-10);
  });
});

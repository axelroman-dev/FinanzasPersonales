import { describe, expect, it } from "vitest";
import { previousMonth, readPeriod } from "./period.ts";

const now = new Date(2027, 0, 10);

describe("readPeriod", () => {
  it("sin fechas, el mes en curso", () => {
    expect(readPeriod({}, false, now)).toEqual({ kind: "month", from: "2027-01-01", to: "2027-01-31", label: "Enero" });
    expect(readPeriod({}, true, now)).toEqual({ kind: "all", label: "Todo" });
  });

  it("un mes completo lleva su nombre, con año si no es el actual", () => {
    expect(readPeriod({ from: "2026-12-01", to: "2026-12-31" }, false, now)).toMatchObject({ kind: "month", label: "Diciembre 2026" });
  });

  it("los rangos no repiten el mes ni el año", () => {
    expect(readPeriod({ from: "2026-12-01", to: "2026-12-17" }, false, now).label).toBe("1 – 17 dic 2026");
    expect(readPeriod({ from: "2026-11-10", to: "2026-12-17" }, false, now).label).toBe("10 nov – 17 dic 2026");
    expect(readPeriod({ from: "2026-12-10", to: "2027-01-02" }, false, now).label).toBe("10 dic 2026 – 2 ene 2027");
    expect(readPeriod({ to: "2026-12-17" }, false, now)).toMatchObject({ kind: "range", label: "Hasta el 17 dic 2026" });
  });
});

describe("previousMonth", () => {
  it("de enero pasa a diciembre", () => {
    expect(previousMonth(readPeriod({}, false, now), now)).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
  });
});

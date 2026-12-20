import { describe, expect, it } from "vitest";
import { formatDateTimeInput, formatDayInput, parseDateTimeInput, parseDayInput } from "./date-input";

const now = new Date(2026, 11, 20, 18, 5);
const day = (text: string) => {
  const d = parseDayInput(text, now);
  return d && formatDayInput(d);
};
const at = (text: string, current = new Date(2026, 11, 20, 9, 30)) => {
  const d = parseDateTimeInput(text, current, now);
  return d && formatDateTimeInput(d);
};

describe("parseDayInput", () => {
  it("día/mes/año, completando lo que falta con hoy", () => {
    expect(day("5/11/2026")).toBe("05/11/2026");
    expect(day("05-11-26")).toBe("05/11/2026");
    expect(day("5.11")).toBe("05/11/2026");
    expect(day("12")).toBe("12/12/2026");
    expect(day("2026-11-05")).toBe("05/11/2026");
  });

  it("con el mes en letras", () => {
    expect(day("3 sep")).toBe("03/09/2026");
    expect(day("3 de Septiembre de 2025")).toBe("03/09/2025");
    expect(day("14 feb. 27")).toBe("14/02/2027");
  });

  it("palabras", () => {
    expect(day("hoy")).toBe("20/12/2026");
    expect(day("Ayer")).toBe("19/12/2026");
    expect(day("antier")).toBe("18/12/2026");
    expect(day("mañana")).toBe("21/12/2026");
  });

  it("lo que no es una fecha", () => {
    for (const text of ["", "31/02/2026", "13/13", "32", "20 xyz", "abc"]) expect(day(text)).toBeNull();
  });
});

describe("parseDateTimeInput", () => {
  it("fecha y hora", () => {
    expect(at("19/12 14:35")).toBe("19/12/2026 14:35");
    expect(at("ayer 8:05")).toBe("19/12/2026 08:05");
    expect(at("19/12/2026, 2:35 pm")).toBe("19/12/2026 14:35");
    expect(at("3 dic 12am")).toBe("03/12/2026 00:00");
    expect(at("3 dic 9 a.m.")).toBe("03/12/2026 09:00");
  });

  it("sin hora conserva la que tenía; solo hora, el día que tenía", () => {
    expect(at("18/12")).toBe("18/12/2026 09:30");
    expect(at("16:45")).toBe("20/12/2026 16:45");
    expect(at("hoy")).toBe("20/12/2026 09:30");
  });

  it("horas imposibles", () => {
    for (const text of ["19/12 25:00", "19/12 10:60", "13pm", "nada"]) expect(at(text)).toBeNull();
  });
});

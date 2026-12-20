import { describe, expect, it } from "vitest";
import { matchesWords } from "./text-search";

describe("matchesWords", () => {
  it("ignora acentos, mayúsculas y el orden", () => {
    expect(matchesWords("Nómina · quincena", "QUINCENA nomina")).toBe(true);
    expect(matchesWords("Café", "cafe")).toBe(true);
  });

  it("todas las palabras deben aparecer", () => {
    expect(matchesWords("Súper Chedraui", "super walmart")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { visibleCategories } from "./visible-categories.ts";

const categories = [
  { id: "comida", children: [{ id: "super" }, { id: "cafe", hidden: true }] },
  { id: "viajes", hidden: true, children: [{ id: "hotel" }, { id: "vuelos" }] },
  { id: "nueva", children: [] },
  { id: "todas-ocultas", children: [{ id: "x", hidden: true }] },
];
const ids = (value: string) => visibleCategories(categories, value).map((c) => [c.id, ...c.children.map((s) => s.id)]);

describe("visibleCategories", () => {
  it("quita las ocultas y las que se quedan sin subcategorías a la vista", () => {
    expect(ids("")).toEqual([["comida", "super"], ["nueva"]]);
  });

  it("conserva la elegida aunque esté oculta, ella o su principal", () => {
    expect(ids("cafe")[0]).toEqual(["comida", "super", "cafe"]);
    expect(ids("hotel")).toContainEqual(["viajes", "hotel"]);
  });
});

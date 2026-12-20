import { describe, expect, it } from "vitest";
import { formatBytes, lastAccessLabel } from "./admin";

describe("formatBytes", () => {
  it("usa la unidad que cabe", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(830_000)).toBe("830 KB");
    expect(formatBytes(1_234_000_000)).toBe("1.2 GB");
    expect(formatBytes(5_000_000)).toBe("5 MB");
  });
});

describe("lastAccessLabel", () => {
  const now = new Date(2026, 11, 20, 18, 0);
  const short = (d: Date) => `${d.getDate()}/${d.getMonth() + 1}`;
  const at = (...args: [number, number, number, number, number]) =>
    new Date(...args).toISOString();

  it("dice cuándo entró, de reciente a lejano", () => {
    expect(lastAccessLabel(null, now, short)).toBe("—");
    expect(lastAccessLabel(at(2026, 11, 20, 17, 50), now, short)).toBe("Ahora");
    expect(lastAccessLabel(at(2026, 11, 20, 17, 20), now, short)).toBe(
      "hace 40 min",
    );
    expect(lastAccessLabel(at(2026, 11, 20, 9, 0), now, short)).toBe(
      "hace 9 h",
    );
    expect(lastAccessLabel(at(2026, 11, 19, 23, 0), now, short)).toBe("Ayer");
    expect(lastAccessLabel(at(2026, 8, 3, 12, 0), now, short)).toBe("3/9");
  });
});

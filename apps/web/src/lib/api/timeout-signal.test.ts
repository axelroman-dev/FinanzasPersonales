import { afterEach, describe, expect, it, vi } from "vitest";
import { timeoutSignal } from "./timeout-signal";

describe("timeoutSignal", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("se cancela al vencer también sin AbortSignal.timeout", () => {
    vi.useFakeTimers();
    vi.stubGlobal("AbortSignal", Object.assign(function () {}, { timeout: undefined }));
    const signal = timeoutSignal(1000);
    expect(signal.aborted).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(signal.aborted).toBe(true);
    expect((signal.reason as DOMException).name).toBe("TimeoutError");
  });
});

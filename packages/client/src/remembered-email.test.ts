import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getRememberedEmail, updateRememberedEmail } from "./remembered-email";

function memoryLocalStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

describe("remembered-email", () => {
  beforeEach(() => {
    vi.stubGlobal("window", { localStorage: memoryLocalStorage() });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("sin nada guardado devuelve null", () => {
    expect(getRememberedEmail()).toBeNull();
  });

  it("recuerda el correo (sin espacios) al entrar con la casilla marcada", () => {
    updateRememberedEmail(" ana@example.com ", true);
    expect(getRememberedEmail()).toBe("ana@example.com");
  });

  it("lo olvida al entrar con la casilla desmarcada", () => {
    updateRememberedEmail("ana@example.com", true);
    updateRememberedEmail("ana@example.com", false);
    expect(getRememberedEmail()).toBeNull();
  });

  it("sin localStorage no falla", () => {
    vi.stubGlobal("window", {
      get localStorage(): Storage {
        throw new DOMException("denegado", "SecurityError");
      },
    });
    expect(getRememberedEmail()).toBeNull();
    expect(() => updateRememberedEmail("ana@example.com", true)).not.toThrow();
  });
});

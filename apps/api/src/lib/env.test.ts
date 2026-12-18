import { describe, expect, it } from "vitest";
import { appUrl, authSecret, legacyEnvNames } from "./env";

describe("variables renombradas", () => {
  it("usan el nombre nuevo y, si falta, el viejo", () => {
    expect(authSecret({ AUTH_SECRET: "nuevo", NEXTAUTH_SECRET: "viejo" })).toBe("nuevo");
    expect(authSecret({ NEXTAUTH_SECRET: "viejo" })).toBe("viejo");
    expect(authSecret({})).toBeUndefined();
    expect(appUrl({ APP_URL: "https://a.mx/", NEXTAUTH_URL: "https://b.mx" })).toBe("https://a.mx");
    expect(appUrl({ NEXTAUTH_URL: "https://b.mx" })).toBe("https://b.mx");
    expect(appUrl({})).toBe("http://localhost:3000");
  });

  it("avisa de los nombres viejos que no tienen el nuevo", () => {
    expect(legacyEnvNames({ NEXTAUTH_SECRET: "x", NEXTAUTH_URL: "y", APP_URL: "y" })).toEqual([
      ["NEXTAUTH_SECRET", "AUTH_SECRET"],
    ]);
    expect(legacyEnvNames({ AUTH_SECRET: "x" })).toEqual([]);
  });
});

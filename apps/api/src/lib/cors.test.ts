import { describe, expect, it } from "vitest";
import { allowedOrigins, corsHeaders } from "./cors";

describe("allowedOrigins", () => {
  it("separa por comas, limpia espacios y la diagonal final", () => {
    expect(
      allowedOrigins({ CORS_ORIGINS: " tauri://localhost, http://tauri.localhost/ ,," })
    ).toEqual(["tauri://localhost", "http://tauri.localhost"]);
  });

  it("sin variable no permite nada", () => {
    expect(allowedOrigins({})).toEqual([]);
  });
});

describe("corsHeaders", () => {
  const allowed = ["tauri://localhost"];

  it("devuelve el origen exacto permitido", () => {
    expect(corsHeaders("tauri://localhost", allowed)?.["Access-Control-Allow-Origin"]).toBe(
      "tauri://localhost"
    );
  });

  it("rechaza otros orígenes y la ausencia de origen", () => {
    expect(corsHeaders("https://evil.example", allowed)).toBeNull();
    expect(corsHeaders("tauri://localhost.evil", allowed)).toBeNull();
    expect(corsHeaders(null, allowed)).toBeNull();
  });

  it("nunca permite cookies entre orígenes", () => {
    expect(corsHeaders("tauri://localhost", allowed)).not.toHaveProperty(
      "Access-Control-Allow-Credentials"
    );
  });
});

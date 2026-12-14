import { describe, expect, it, vi } from "vitest";
import { createTokenAuth, type StoredTokens, type TokenStorage } from "./token-auth";

function memoryStorage(initial: StoredTokens | null = null): TokenStorage & { value: StoredTokens | null } {
  const s = {
    value: initial,
    load: async () => s.value,
    save: async (t: StoredTokens) => {
      s.value = t;
    },
    clear: async () => {
      s.value = null;
    },
  };
  return s;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("createTokenAuth", () => {
  it("login guarda el par con su vencimiento", async () => {
    const storage = memoryStorage();
    const fetchMock = vi.fn(async () => json(200, { accessToken: "a1", refreshToken: "r1", expiresIn: 900 }));
    const auth = createTokenAuth({ baseUrl: "https://api.example/", storage, onSessionLost: () => {}, fetch: fetchMock, now: () => 1000 });

    expect(await auth.login("a@b.c", "x")).toEqual({ ok: true });
    expect(storage.value).toEqual({ accessToken: "a1", refreshToken: "r1", expiresAt: 1000 + 900_000 });
    expect(fetchMock).toHaveBeenCalledWith("https://api.example/api/token", expect.objectContaining({ method: "POST" }));
  });

  it("login fallido devuelve el error del servidor", async () => {
    const auth = createTokenAuth({
      baseUrl: "",
      storage: memoryStorage(),
      onSessionLost: () => {},
      fetch: async () => json(401, { error: "Credenciales inválidas" }),
    });
    expect(await auth.login("a@b.c", "x")).toEqual({ ok: false, error: "Credenciales inválidas" });
  });

  it("renueva antes de que venza y usa el token nuevo", async () => {
    const storage = memoryStorage({ accessToken: "viejo", refreshToken: "r1", expiresAt: 30_000 });
    const fetchMock = vi.fn(async () => json(200, { accessToken: "nuevo", refreshToken: "r2", expiresIn: 900 }));
    const auth = createTokenAuth({ baseUrl: "", storage, onSessionLost: () => {}, fetch: fetchMock, now: () => 0 });

    expect(await auth.getAccessToken()).toBe("nuevo");
    expect(storage.value?.refreshToken).toBe("r2");
  });

  it("no renueva dos veces a la vez (el refresh token es de un solo uso)", async () => {
    const storage = memoryStorage({ accessToken: "viejo", refreshToken: "r1", expiresAt: 0 });
    let resolve!: (r: Response) => void;
    const fetchMock = vi.fn(() => new Promise<Response>((r) => (resolve = r)));
    const auth = createTokenAuth({ baseUrl: "", storage, onSessionLost: () => {}, fetch: fetchMock, now: () => 0 });

    const a = auth.refresh();
    const b = auth.refresh();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    resolve(json(200, { accessToken: "nuevo", refreshToken: "r2", expiresIn: 900 }));
    expect(await a).toBe(true);
    expect(await b).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("si el servidor rechaza la renovación borra la sesión", async () => {
    const storage = memoryStorage({ accessToken: "a", refreshToken: "r1", expiresAt: 0 });
    const auth = createTokenAuth({ baseUrl: "", storage, onSessionLost: () => {}, fetch: async () => json(401, {}) });
    expect(await auth.refresh()).toBe(false);
    expect(storage.value).toBeNull();
  });

  it("sin red conserva la sesión", async () => {
    const storage = memoryStorage({ accessToken: "a", refreshToken: "r1", expiresAt: 0 });
    const auth = createTokenAuth({
      baseUrl: "",
      storage,
      onSessionLost: () => {},
      fetch: async () => {
        throw new TypeError("Failed to fetch");
      },
    });
    expect(await auth.refresh()).toBe(false);
    expect(storage.value?.refreshToken).toBe("r1");
  });

  it("logout borra local y anula en el servidor", async () => {
    const storage = memoryStorage({ accessToken: "a", refreshToken: "r1", expiresAt: 0 });
    const fetchMock = vi.fn(async () => json(200, { ok: true }));
    const auth = createTokenAuth({ baseUrl: "", storage, onSessionLost: () => {}, fetch: fetchMock });
    await auth.logout();
    expect(storage.value).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith("/api/token/revoke", expect.objectContaining({ body: JSON.stringify({ refreshToken: "r1" }) }));
  });

  it("logout no espera para siempre a un servidor que no responde", async () => {
    // El AbortSignal.timeout nativo no sigue los relojes falsos: se usa el respaldo
    vi.useFakeTimers();
    vi.stubGlobal("AbortSignal", Object.assign(function () {}, { timeout: undefined }));
    try {
      const storage = memoryStorage({ accessToken: "a", refreshToken: "r1", expiresAt: 0 });
      const auth = createTokenAuth({
        baseUrl: "",
        storage,
        onSessionLost: () => {},
        fetch: (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
          }),
      });
      const done = auth.logout();
      await vi.advanceTimersByTimeAsync(5000);
      await expect(done).resolves.toBeUndefined();
      expect(storage.value).toBeNull();
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it("una renovación que termina después del logout no guarda tokens", async () => {
    const storage = memoryStorage({ accessToken: "a", refreshToken: "r1", expiresAt: 0 });
    let answer!: (res: Response) => void;
    const auth = createTokenAuth({
      baseUrl: "",
      storage,
      onSessionLost: () => {},
      fetch: async (url) =>
        String(url).endsWith("/refresh")
          ? new Promise<Response>((resolve) => (answer = resolve))
          : json(200, { ok: true }),
    });
    const refreshing = auth.refresh();
    await vi.waitFor(() => expect(answer).toBeDefined());
    await auth.logout();
    answer(json(200, { accessToken: "a2", refreshToken: "r2", expiresIn: 900 }));
    expect(await refreshing).toBe(false);
    expect(storage.value).toBeNull();
  });
});

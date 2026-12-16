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

describe("createTokenAuth en la web (refresh token en cookie)", () => {
  type Call = [string, RequestInit];

  function webAuth(responses: Response[], lock?: (fn: () => Promise<unknown>) => Promise<unknown>) {
    const storage = memoryStorage();
    const fetchMock = vi.fn<(...args: Call) => Promise<Response>>(async () => responses.shift() ?? json(500, {}));
    const auth = createTokenAuth({
      baseUrl: "",
      storage,
      refreshCookie: true,
      onSessionLost: () => {},
      fetch: fetchMock as unknown as typeof fetch,
      now: () => 0,
      ...(lock && { lock: lock as never }),
    });
    return { auth, storage, fetchMock };
  }

  const headersOf = (init: RequestInit) => init.headers as Record<string, string>;

  it("login manda el encabezado de la web con la cookie y guarda solo el access token", async () => {
    const { auth, storage, fetchMock } = webAuth([json(200, { accessToken: "a1", expiresIn: 900 })]);
    expect(await auth.login("a@b.c", "x")).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/token");
    expect(headersOf(init)["X-Web-Session"]).toBe("1");
    expect(init.credentials).toBe("same-origin");
    expect(storage.value).toEqual({ accessToken: "a1", refreshToken: "", expiresAt: 900_000 });
  });

  it("recién cargada, pide el access token con la cookie", async () => {
    const { auth, fetchMock } = webAuth([json(200, { accessToken: "a1", expiresIn: 900 })]);
    expect(await auth.getAccessToken()).toBe("a1");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/token/refresh");
    expect(init.body).toBe("{}");
    expect(headersOf(init)["X-Web-Session"]).toBe("1");
    // Ya en memoria: no vuelve a pedirlo
    expect(await auth.getAccessToken()).toBe("a1");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("sin cookie válida no vuelve a intentarlo hasta el próximo login", async () => {
    const { auth, fetchMock } = webAuth([
      json(401, { error: "Sesión vencida" }),
      json(200, { accessToken: "a1", expiresIn: 900 }),
    ]);
    expect(await auth.getAccessToken()).toBeNull();
    expect(await auth.getAccessToken()).toBeNull();
    expect(await auth.refresh()).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await auth.login("a@b.c", "x");
    expect(await auth.getAccessToken()).toBe("a1");
  });

  it("renueva dentro del candado entre pestañas", async () => {
    const lock = vi.fn((fn: () => Promise<unknown>) => fn());
    const { auth } = webAuth([json(200, { accessToken: "a1", expiresIn: 900 })], lock);
    await auth.refresh();
    expect(lock).toHaveBeenCalledTimes(1);
  });

  it("logout anula la sesión de la cookie aunque no haya token en memoria", async () => {
    const { auth, fetchMock } = webAuth([json(200, { ok: true })]);
    await auth.logout();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/token/revoke");
    expect(init.body).toBe("{}");
    expect(headersOf(init)["X-Web-Session"]).toBe("1");
    // Después del logout no intenta renovar
    expect(await auth.getAccessToken()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

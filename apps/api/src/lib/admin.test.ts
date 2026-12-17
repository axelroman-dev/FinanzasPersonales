import { beforeEach, describe, expect, it, vi } from "vitest";

const findUnique = vi.fn();
const upsert = vi.fn();
vi.mock("@finanzas/api/lib/db", () => ({ prisma: { appConfig: { findUnique, upsert } } }));

const { getRegistrationConfig, setRegistrationConfig } = await import("./admin");

beforeEach(async () => {
  findUnique.mockReset();
  upsert.mockReset();
  // Vacía el caché compartido entre pruebas
  await setRegistrationConfig(false, "admin");
});

describe("getRegistrationConfig", () => {
  it("lee la base una vez y cachea 60 s", async () => {
    findUnique.mockResolvedValue({ allowRegistration: true });
    expect(await getRegistrationConfig(1_000)).toBe(true);
    findUnique.mockResolvedValue({ allowRegistration: false });
    expect(await getRegistrationConfig(60_999)).toBe(true);
    expect(findUnique).toHaveBeenCalledTimes(1);
    expect(await getRegistrationConfig(61_000)).toBe(false);
    expect(findUnique).toHaveBeenCalledTimes(2);
  });

  it("sin configuración guardada, el registro está cerrado", async () => {
    findUnique.mockResolvedValue(null);
    expect(await getRegistrationConfig()).toBe(false);
  });

  it("setRegistrationConfig guarda e invalida el caché", async () => {
    findUnique.mockResolvedValue({ allowRegistration: false });
    expect(await getRegistrationConfig(1_000)).toBe(false);
    await setRegistrationConfig(true, "admin-1");
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: { allowRegistration: true, updatedById: "admin-1" } })
    );
    findUnique.mockResolvedValue({ allowRegistration: true });
    expect(await getRegistrationConfig(2_000)).toBe(true);
  });
});

import { prisma } from "@finanzas/api/lib/db";

/** Cuánto vale la configuración leída antes de volver a la base */
const TTL_MS = 60_000;

type Cached = { value: boolean; at: number };

// En globalThis: Next puede cargar este módulo más de una vez (una copia por
// ruta) y todas deben ver la misma configuración y la misma invalidación.
// Un solo proceso, igual que rate-limit.ts.
const store = globalThis as unknown as { registrationConfig?: Cached };

/** ¿Está abierto el registro? Se cachea 60 s; setRegistrationConfig lo invalida. */
export async function getRegistrationConfig(now: number = Date.now()): Promise<boolean> {
  const cached = store.registrationConfig;
  if (cached && now - cached.at < TTL_MS) return cached.value;
  const config = await prisma.appConfig.findUnique({
    where: { id: "singleton" },
  });
  const value = config?.allowRegistration ?? false;
  store.registrationConfig = { value, at: now };
  return value;
}

export async function setRegistrationConfig(
  allow: boolean,
  adminId: string
): Promise<void> {
  await prisma.appConfig.upsert({
    where: { id: "singleton" },
    update: { allowRegistration: allow, updatedById: adminId },
    create: {
      id: "singleton",
      allowRegistration: allow,
      updatedById: adminId,
    },
  });
  store.registrationConfig = undefined;
}

import { PrismaClient } from "@prisma/client";

/**
 * Antes de los tests de contrato: espera a que el servidor responda y borra
 * lo que dejaron corridas anteriores (usuarios @contract.test).
 */
export default async function setup() {
  const apiUrl = (process.env.API_URL ?? "").replace(/\/+$/, "");
  if (!apiUrl) throw new Error("Falta API_URL: la URL del servidor contra el que corren los tests");

  // El primer request a `next dev` compila: puede tardar
  const deadline = Date.now() + 120_000;
  let lastError = "";
  for (;;) {
    try {
      const res = await fetch(`${apiUrl}/api/public/config`);
      if (res.ok) break;
      lastError = `HTTP ${res.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    if (Date.now() > deadline) {
      throw new Error(
        `El servidor no responde en ${apiUrl} (${lastError}). Levántalo con npm run test:contract:server`
      );
    }
    await new Promise((r) => setTimeout(r, 1000));
  }

  const prisma = new PrismaClient();
  try {
    // Las relaciones con usuarios van en cascada, salvo quién cambió la configuración
    await prisma.appConfig.upsert({
      where: { id: "singleton" },
      update: { allowRegistration: false, updatedById: null },
      create: { id: "singleton", allowRegistration: false },
    });
    // Los movimientos de un usuario apuntan a sus cuentas sin cascada: primero ellos
    const users = { user: { email: { endsWith: "@contract.test" } } };
    await prisma.transaction.deleteMany({ where: users });
    await prisma.subscription.deleteMany({ where: users });
    await prisma.user.deleteMany({ where: { email: { endsWith: "@contract.test" } } });
    await prisma.pendingRegistration.deleteMany({ where: { email: { endsWith: "@contract.test" } } });
  } finally {
    await prisma.$disconnect();
  }
}

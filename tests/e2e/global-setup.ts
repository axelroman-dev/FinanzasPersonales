import { PrismaClient } from "@prisma/client";
import { E2E_DOMAIN } from "./fixtures";

/** Antes de los tests e2e: borra lo que dejaron corridas anteriores (usuarios @e2e.test) */
export default async function setup() {
  const prisma = new PrismaClient();
  try {
    // Los movimientos de un usuario apuntan a sus cuentas sin cascada: primero ellos
    const users = { user: { email: { endsWith: `@${E2E_DOMAIN}` } } };
    await prisma.transaction.deleteMany({ where: users });
    await prisma.subscription.deleteMany({ where: users });
    await prisma.user.deleteMany({ where: { email: { endsWith: `@${E2E_DOMAIN}` } } });
  } finally {
    await prisma.$disconnect();
  }
}

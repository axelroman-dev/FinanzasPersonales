import bcrypt from "bcryptjs";
import type { User } from "@prisma/client";
import { prisma } from "@finanzas/api/lib/db";

export type CredentialsResult =
  | { ok: true; user: User }
  | { ok: false; reason: "invalid" | "inactive" };

/**
 * Revisa correo y contraseña para el login (/api/token), el mismo para la
 * web y las apps nativas.
 */
export async function verifyCredentials(
  email: string,
  password: string
): Promise<CredentialsResult> {
  // Sin distinguir mayúsculas: el registro guarda el correo en minúsculas
  const user = await prisma.user.findFirst({
    where: { email: { equals: email.trim(), mode: "insensitive" } },
  });
  // Sin contraseña: invitación pendiente, todavía no puede entrar
  if (!user?.passwordHash) return { ok: false, reason: "invalid" };
  if (!(await bcrypt.compare(password, user.passwordHash))) {
    return { ok: false, reason: "invalid" };
  }
  if (!user.isActive) return { ok: false, reason: "inactive" };
  return { ok: true, user };
}

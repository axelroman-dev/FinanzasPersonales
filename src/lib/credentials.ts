import bcrypt from "bcryptjs";
import type { User } from "@prisma/client";
import { prisma } from "@/lib/db";

export type CredentialsResult =
  | { ok: true; user: User }
  | { ok: false; reason: "invalid" | "inactive" };

/**
 * Revisa correo y contraseña. Lo usan el login web (NextAuth) y el de las
 * apps nativas (/api/token), para que las reglas sean las mismas.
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

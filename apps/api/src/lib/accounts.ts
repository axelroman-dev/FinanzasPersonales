import { prisma } from "@finanzas/api/lib/db";
import { normalizeText } from "@finanzas/shared/text-search";

/**
 * El error si el usuario ya tiene otra cuenta con ese nombre, también
 * archivada; null si está libre. Sin distinguir mayúsculas ni acentos.
 */
export async function nameTakenError(userId: string, name: string, exceptId?: string): Promise<string | null> {
  const accounts = await prisma.account.findMany({
    where: { userId, ...(exceptId && { id: { not: exceptId } }) },
    select: { name: true, archivedAt: true },
  });
  const same = accounts.filter((a) => normalizeText(a.name.trim()) === normalizeText(name.trim()));
  if (same.length === 0) return null;
  const active = same.find((a) => !a.archivedAt);
  return active
    ? `Ya tienes una cuenta llamada «${active.name}»`
    : `Ya tienes una cuenta archivada llamada «${same[0].name}»: reactívala o usa otro nombre`;
}

/** Una cuenta archivada conserva lo que tiene, pero no recibe nada nuevo */
export function archivedError(account: { name: string }): string {
  return `La cuenta «${account.name}» está archivada: reactívala para usarla`;
}

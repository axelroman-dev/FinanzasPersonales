import { prisma } from "@finanzas/api/lib/db";
import type { AccountType } from "@finanzas/shared/account-types";

/** Cuenta tal como la entrega la API (montos como número, no Decimal) */
export type AccountDTO = {
  id: string;
  name: string;
  type: AccountType;
  balance: number;
  currency: string;
  includeInBalance: boolean;
  creditLimit: number | null;
  cutoffDay: number | null;
  paymentDay: number | null;
  /** Con transferencias la moneda ya no se cambia: ambas cuentas deben usar la misma */
  currencyLocked: boolean;
  /** Mensualidades de MSI con fecha futura; ya son parte de la deuda */
  msiPending: number;
  /** Cuándo se archivó; null si está activa */
  archivedAt: string | null;
};

/** Cuentas activas del usuario (o las archivadas), por tipo y luego por antigüedad */
export async function listAccounts(userId: string, archived = false): Promise<AccountDTO[]> {
  const [accounts, installments] = await Promise.all([
    prisma.account.findMany({
      where: { userId, archivedAt: archived ? { not: null } : null },
      orderBy: [{ type: "asc" }, { createdAt: "asc" }],
      include: {
        _count: {
          select: {
            transactions: { where: { type: "TRANSFER" } },
            transferTransactions: true,
          },
        },
      },
    }),
    prisma.transaction.groupBy({
      by: ["accountId"],
      where: { userId, msiParentId: { not: null }, date: { gt: new Date() } },
      _sum: { amount: true },
    }),
  ]);
  const msiPending = new Map(installments.map((i) => [i.accountId, Number(i._sum.amount ?? 0)]));
  return accounts.map((a) => ({
    id: a.id,
    name: a.name,
    type: a.type,
    balance: Number(a.balance),
    currency: a.currency,
    includeInBalance: a.includeInBalance,
    creditLimit: a.creditLimit ? Number(a.creditLimit) : null,
    cutoffDay: a.cutoffDay,
    paymentDay: a.paymentDay,
    currencyLocked: a._count.transactions + a._count.transferTransactions > 0,
    msiPending: msiPending.get(a.id) ?? 0,
    archivedAt: a.archivedAt?.toISOString() ?? null,
  }));
}

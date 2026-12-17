import { prisma } from "@finanzas/api/lib/db";

/** Cuenta tal como la entrega la API (montos como número, no Decimal) */
export type AccountDTO = {
  id: string;
  name: string;
  type: "DEBIT" | "CREDIT" | "SAVINGS" | "VOUCHER";
  balance: number;
  currency: string;
  includeInBalance: boolean;
  creditLimit: number | null;
  cutoffDay: number | null;
  paymentDay: number | null;
  /** Con transferencias la moneda ya no se cambia: ambas cuentas deben usar la misma */
  currencyLocked: boolean;
};

/** Cuentas del usuario, por tipo y luego por antigüedad */
export async function listAccounts(userId: string): Promise<AccountDTO[]> {
  const accounts = await prisma.account.findMany({
    where: { userId },
    orderBy: [{ type: "asc" }, { createdAt: "asc" }],
    include: {
      _count: {
        select: {
          transactions: { where: { type: "TRANSFER" } },
          transferTransactions: true,
        },
      },
    },
  });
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
  }));
}

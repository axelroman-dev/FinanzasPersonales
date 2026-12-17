import type { Prisma } from "@prisma/client";
import { prisma } from "@finanzas/api/lib/db";
import { INTERNAL_CATEGORIES } from "@finanzas/api/lib/internal-categories";
import type { TransactionFilters } from "@finanzas/shared/transaction-filters";
import { isCardPayment } from "@finanzas/shared/account-types";

export type { TransactionFilters };

/** Tope de movimientos por consulta */
const LIST_LIMIT = 500;

/** Movimiento como lo muestra la tabla de Movimientos */
export type TransactionRowDTO = {
  id: string;
  type: "INCOME" | "EXPENSE" | "TRANSFER";
  amount: number;
  /** Moneda de la cuenta del movimiento */
  currency: string;
  /** Cobro de suscripción convertido: monto original y tasa (1 original = N cuenta) */
  original: { amount: number; currency: string; rate: number | null } | null;
  date: string;
  description: string;
  category: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  categoryIcon: string | null;
  /** Movimiento con categoría interna (balance inicial o ajuste de cuenta) */
  isAdjustment: boolean;
  /** Movimiento de «Balance inicial»: se muestra neutro, no es ingreso ni gasto */
  isInitialBalance: boolean;
  accountName: string;
  transferAccountName: string | null;
  /** Transferencia de débito/ahorro a una tarjeta de crédito */
  isCardPayment: boolean;
  isMsi: boolean;
  msiParentId: string | null;
  msiInstallments: number | null;
  subscriptionName: string | null;
  // Para el formulario de edición
  categoryId: string | null;
  accountId: string;
  transferAccountId: string | null;
  attachmentCount: number;
};

/** Los movimientos más recientes del usuario que cumplen los filtros */
export async function listTransactions(
  userId: string,
  filters: TransactionFilters
): Promise<TransactionRowDTO[]> {
  const where: Prisma.TransactionWhereInput = { userId };
  if (filters.from || filters.to) {
    const date: Prisma.DateTimeFilter = {};
    // Días locales, como se guardan los movimientos ("YYYY-MM-DD" es la
    // medianoche local): new Date("YYYY-MM-DD") sería UTC y, en una zona
    // detrás de UTC, correría el rango un día
    if (filters.from) date.gte = new Date(`${filters.from}T00:00:00`);
    if (filters.to) date.lte = new Date(`${filters.to}T23:59:59.999`);
    where.date = date;
  }
  if (filters.type === "CARD_PAYMENT") {
    // Pago de tarjeta: transferencia de una cuenta que no es de crédito a una que sí
    where.type = "TRANSFER";
    where.transferAccount = { type: "CREDIT" };
    where.account = { type: { not: "CREDIT" } };
  } else if (filters.type) {
    where.type = filters.type;
  }
  if (filters.accountId) {
    where.OR = [{ accountId: filters.accountId }, { transferAccountId: filters.accountId }];
  }
  if (filters.categoryId) {
    // Traer la categoría y todas sus subcategorías para filtrar
    const cat = await prisma.category.findFirst({
      where: { id: filters.categoryId, userId },
      include: { children: true },
    });
    if (cat) {
      const ids = [cat.id, ...cat.children.map((c) => c.id)];
      where.categoryId = { in: ids };
    }
  }
  if (filters.msi === "true") where.isMsi = true;
  if (filters.msi === "false") where.isMsi = false;

  const transactions = await prisma.transaction.findMany({
    where,
    include: {
      account: true,
      transferAccount: true,
      subscription: { select: { name: true } },
      categoryRef: { include: { parent: true } },
      _count: { select: { attachments: true } },
    },
    orderBy: { date: "desc" },
    take: LIST_LIMIT,
  });

  return transactions.map((t) => {
    const cat = t.categoryRef;
    const cardPayment =
      t.type === "TRANSFER" && isCardPayment(t.account.type, t.transferAccount?.type);
    const rootCat = cat?.parent ?? cat;
    return {
      id: t.id,
      type: t.type,
      amount: Number(t.amount),
      currency: t.account.currency,
      original:
        t.originalAmount && t.originalCurrency
          ? {
              amount: Number(t.originalAmount),
              currency: t.originalCurrency,
              rate: t.exchangeRate ? Number(t.exchangeRate) : null,
            }
          : null,
      date: t.date.toISOString(),
      description: t.description,
      category: t.category,
      categoryName: cat ? `${rootCat?.name ?? ""}${cat.parent ? ` › ${cat.name}` : ""}` : null,
      // Las subcategorías usan el color de su principal
      categoryColor: rootCat?.color ?? null,
      categoryIcon: cat ? cat.icon ?? rootCat?.icon ?? null : null,
      // El pago de tarjeta también tiene categoría interna, pero no es un ajuste
      isAdjustment: cat?.kind === "INTERNAL" && !cardPayment,
      isInitialBalance:
        cat?.kind === "INTERNAL" && cat.name === INTERNAL_CATEGORIES.INITIAL_BALANCE,
      accountName: t.account.name,
      transferAccountName: t.transferAccount?.name ?? null,
      isCardPayment: cardPayment,
      isMsi: t.isMsi,
      msiParentId: t.msiParentId,
      msiInstallments: t.msiInstallments,
      subscriptionName: t.subscription?.name ?? null,
      categoryId: t.categoryId,
      accountId: t.accountId,
      transferAccountId: t.transferAccountId,
      attachmentCount: t._count.attachments,
    };
  });
}

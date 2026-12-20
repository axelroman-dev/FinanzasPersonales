import type { Prisma } from "@prisma/client";
import { prisma } from "@finanzas/api/lib/db";
import type { SessionUser } from "@finanzas/api/lib/auth";
import { getUserConverter } from "@finanzas/api/lib/exchange-rates";
import { excludeInstallments } from "@finanzas/api/lib/msi-installments";
import { INTERNAL_CATEGORIES, excludeInternal } from "@finanzas/api/lib/internal-categories";
import type { TransactionFilters } from "@finanzas/shared/transaction-filters";
import { isCardPayment } from "@finanzas/shared/account-types";
import { ratesInfo } from "@finanzas/shared/converter";
import { matchesWords } from "@finanzas/shared/text-search";

export type { TransactionFilters };

/** Tope de movimientos de la lista sin páginas */
const LIST_LIMIT = 500;
/** Movimientos por página, más los que falten para no partir un día */
const PAGE_SIZE = 50;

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

/** El filtro de Prisma para los movimientos del usuario que cumplen `filters` */
async function transactionWhere(userId: string, filters: TransactionFilters): Promise<Prisma.TransactionWhereInput> {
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

  if (filters.q) {
    // Se compara aquí y no en SQL para ignorar los acentos ("nomina" encuentra
    // "Nómina"): ILIKE no los ignora sin la extensión unaccent
    const rows = await prisma.transaction.findMany({
      where: { userId },
      distinct: ["description"],
      select: { description: true },
    });
    where.description = { in: rows.map((r) => r.description).filter((d) => matchesWords(d, filters.q!)) };
  }
  return where;
}

/** Los movimientos que cumplen `where`, del más reciente al más antiguo */
async function findTransactions(where: Prisma.TransactionWhereInput, take?: number): Promise<TransactionRowDTO[]> {
  const transactions = await prisma.transaction.findMany({
    where,
    include: {
      account: true,
      transferAccount: true,
      subscription: { select: { name: true } },
      categoryRef: { include: { parent: true } },
      _count: { select: { attachments: true } },
    },
    // El id desempata los de la misma hora: el orden no cambia entre páginas
    orderBy: [{ date: "desc" }, { id: "desc" }],
    take,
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

/**
 * Los movimientos más recientes que cumplen los filtros, hasta el tope. La
 * usan las apps instaladas anteriores a `pageTransactions`.
 */
export async function listTransactions(userId: string, filters: TransactionFilters): Promise<TransactionRowDTO[]> {
  return findTransactions(await transactionWhere(userId, filters), LIST_LIMIT);
}

/**
 * Totales de todo el filtro, no solo de la página, en la moneda principal.
 * `count` cuenta todos; ingresos y gastos no incluyen transferencias, ajustes
 * ni mensualidades de MSI (la compra ya cuenta completa).
 */
async function transactionTotals(user: SessionUser, where: Prisma.TransactionWhereInput) {
  const [count, sums, accounts, converter] = await Promise.all([
    prisma.transaction.count({ where }),
    prisma.transaction.groupBy({
      by: ["type", "accountId"],
      where: { AND: [where, { type: { in: ["INCOME", "EXPENSE"] } }, excludeInternal, excludeInstallments] },
      _sum: { amount: true },
    }),
    prisma.account.findMany({ where: { userId: user.id }, select: { id: true, currency: true } }),
    getUserConverter(user),
  ]);
  const currencies = new Map(accounts.map((a) => [a.id, a.currency]));
  let income = 0;
  let expense = 0;
  for (const row of sums) {
    const amount = converter.toBase(Number(row._sum.amount ?? 0), currencies.get(row.accountId)!);
    if (row.type === "INCOME") income += amount;
    else expense += amount;
  }
  return { count, income, expense, rates: ratesInfo(converter) };
}

/**
 * Una página de movimientos, por días completos: la siguiente son los
 * anteriores a `nextBefore` ("YYYY-MM-DD", sin incluirlo). Los totales solo
 * van en la primera.
 */
export async function pageTransactions(user: SessionUser, filters: TransactionFilters, before?: string) {
  const all = await transactionWhere(user.id, filters);
  const where: Prisma.TransactionWhereInput = before
    ? { AND: [all, { date: { lt: new Date(`${before}T00:00:00`) } }] }
    : all;

  // La página llega hasta el principio del día del último movimiento que cabe
  const last = await prisma.transaction.findFirst({
    where,
    orderBy: [{ date: "desc" }, { id: "desc" }],
    skip: PAGE_SIZE - 1,
    select: { date: true },
  });
  const start = last && new Date(last.date.getFullYear(), last.date.getMonth(), last.date.getDate());
  const [items, older, totals] = await Promise.all([
    findTransactions(start ? { AND: [where, { date: { gte: start } }] } : where),
    start && prisma.transaction.findFirst({ where: { AND: [where, { date: { lt: start } }] }, select: { id: true } }),
    before ? null : transactionTotals(user, all),
  ]);

  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    items,
    nextBefore:
      start && older ? `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}` : null,
    totals,
  };
}

export type TransactionPageDTO = Awaited<ReturnType<typeof pageTransactions>>;

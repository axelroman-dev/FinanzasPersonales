import { z } from "zod";

/**
 * Forma del JSON de cada respuesta. No son snapshots: validan campos y tipos
 * (los campos de más se permiten), para detectar si la migración quita,
 * renombra o cambia el tipo de algo que el cliente lee.
 */

export const isoDate = z.iso.datetime({ offset: true });
/** Los Decimal de Prisma viajan como texto ("1234.5") */
export const decimal = z.string().regex(/^-?\d+(\.\d+)?$/);

export const errorBody = z.object({ error: z.string() });
export const okBody = z.object({ ok: z.literal(true) });

export const ratesInfo = z.object({
  base: z.string().length(3),
  provider: z.string(),
  fetchedAt: isoDate.nullable(),
  missing: z.array(z.string()),
});

export const tokenPair = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresIn: z.number().int().positive(),
});

export const me = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.enum(["USER", "ADMIN"]),
  isSystem: z.boolean(),
  mustChangePassword: z.boolean(),
  primaryCurrency: z.string().length(3),
  currencies: z.array(z.string().length(3)),
  onboarded: z.boolean(),
});

export const publicConfig = z.object({
  allowRegistration: z.boolean(),
  canResetPassword: z.boolean(),
});

const categoryKind = z.enum(["INCOME", "EXPENSE", "INTERNAL"]);

export type CategoryNode = {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  kind: "INCOME" | "EXPENSE" | "INTERNAL";
  parentId: string | null;
  hidden: boolean;
  usageCount: number;
  children: CategoryNode[];
};

export const categoryNode: z.ZodType<CategoryNode> = z.lazy(() =>
  z.object({
    id: z.string(),
    name: z.string(),
    color: z.string().nullable(),
    icon: z.string().nullable(),
    kind: categoryKind,
    parentId: z.string().nullable(),
    hidden: z.boolean(),
    usageCount: z.number().int(),
    children: z.array(categoryNode),
  })
);

/** Fila de Category tal cual (POST/PATCH) */
export const categoryRow = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string(),
  parentId: z.string().nullable(),
  kind: categoryKind,
  color: z.string().nullable(),
  icon: z.string().nullable(),
  hidden: z.boolean(),
  createdAt: isoDate,
  updatedAt: isoDate,
});

export const categoryMonthTotals = z.object({
  byParent: z.record(z.string(), z.number()),
  bySubcategory: z.array(
    z.object({
      subcategoryId: z.string(),
      subcategoryName: z.string(),
      color: z.string().nullable(),
      parentId: z.string().nullable(),
      count: z.number().int(),
      total: z.number(),
      byType: z.object({ INCOME: z.number(), EXPENSE: z.number() }),
    })
  ),
  totals: z.object({ INCOME: z.number(), EXPENSE: z.number() }),
  summaries: z.record(
    z.string(),
    z.object({ total: z.number(), count: z.number().int(), previous: z.number(), average: z.number().nullable() })
  ),
  period: z.object({ year: z.number().int(), month: z.number().int() }),
});

const accountType = z.enum(["DEBIT", "CASH", "CREDIT", "SAVINGS", "INVESTMENT", "VOUCHER"]);

export const accountDTO = z.object({
  id: z.string(),
  name: z.string(),
  type: accountType,
  balance: z.number(),
  currency: z.string().length(3),
  includeInBalance: z.boolean(),
  creditLimit: z.number().nullable(),
  cutoffDay: z.number().int().nullable(),
  paymentDay: z.number().int().nullable(),
  currencyLocked: z.boolean(),
  msiPending: z.number(),
  archivedAt: isoDate.nullable(),
});

/** Fila de Account tal cual (POST/PATCH) */
export const accountRow = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string(),
  type: accountType,
  balance: decimal,
  currency: z.string().length(3),
  includeInBalance: z.boolean(),
  creditLimit: decimal.nullable(),
  cutoffDay: z.number().int().nullable(),
  paymentDay: z.number().int().nullable(),
  archivedAt: isoDate.nullable(),
  createdAt: isoDate,
  updatedAt: isoDate,
});

export const accountUsage = z.object({
  txCount: z.number().int(),
  ownTxCount: z.number().int(),
  transferCount: z.number().int(),
  subCount: z.number().int(),
});

const txType = z.enum(["INCOME", "EXPENSE", "TRANSFER"]);

/** Fila de Transaction tal cual (POST/PATCH) */
export const transactionRow = z.object({
  id: z.string(),
  userId: z.string(),
  type: txType,
  amount: decimal,
  date: isoDate,
  description: z.string(),
  category: z.string().nullable(),
  categoryId: z.string().nullable(),
  accountId: z.string(),
  transferAccountId: z.string().nullable(),
  isMsi: z.boolean(),
  msiParentId: z.string().nullable(),
  msiTotalAmount: decimal.nullable(),
  msiInstallments: z.number().int().nullable(),
  subscriptionId: z.string().nullable(),
  originalAmount: decimal.nullable(),
  originalCurrency: z.string().nullable(),
  exchangeRate: decimal.nullable(),
  createdAt: isoDate,
  updatedAt: isoDate,
});

export const transactionDTO = z.object({
  id: z.string(),
  type: txType,
  amount: z.number(),
  currency: z.string().length(3),
  original: z
    .object({ amount: z.number(), currency: z.string(), rate: z.number().nullable() })
    .nullable(),
  date: isoDate,
  description: z.string(),
  category: z.string().nullable(),
  categoryName: z.string().nullable(),
  categoryColor: z.string().nullable(),
  categoryIcon: z.string().nullable(),
  isAdjustment: z.boolean(),
  isInitialBalance: z.boolean(),
  accountName: z.string(),
  transferAccountName: z.string().nullable(),
  isCardPayment: z.boolean(),
  isMsi: z.boolean(),
  msiParentId: z.string().nullable(),
  msiInstallments: z.number().int().nullable(),
  subscriptionName: z.string().nullable(),
  categoryId: z.string().nullable(),
  accountId: z.string(),
  transferAccountId: z.string().nullable(),
  attachmentCount: z.number().int(),
});

export const transactionPage = z.object({
  items: z.array(transactionDTO),
  nextBefore: z.string().nullable(),
  totals: z
    .object({ count: z.number().int(), income: z.number(), expense: z.number(), rates: ratesInfo })
    .nullable(),
});

export const formOptions = z.object({
  accounts: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      type: accountType,
      balance: z.number(),
      currency: z.string(),
    })
  ),
  archivedAccounts: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      type: accountType,
      balance: z.number(),
      currency: z.string(),
    })
  ),
  creditAccounts: z.array(
    z.object({ id: z.string(), name: z.string(), creditLimit: z.number().nullable() })
  ),
  categories: z.array(categoryNode),
  attachmentsEnabled: z.boolean(),
  descriptions: z.array(z.string()),
  currencies: z.array(z.string()),
  rates: z.record(z.string(), z.number()),
});

export const attachment = z.object({
  id: z.string(),
  originalName: z.string(),
  mimeType: z.string(),
  size: z.number().int(),
  createdAt: isoDate,
});

/** Fila de Subscription tal cual (POST/PATCH) */
export const subscriptionRow = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string(),
  amount: decimal,
  currency: z.string().length(3),
  billingDay: z.number().int(),
  frequency: z.enum(["MONTHLY", "YEARLY"]),
  billingMonth: z.number().int().nullable(),
  nextChargeAt: isoDate.nullable(),
  categoryId: z.string().nullable(),
  isActive: z.boolean(),
  accountId: z.string(),
  createdAt: isoDate,
  updatedAt: isoDate,
});

export const subscriptionsList = z.object({
  subscriptions: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      amount: z.number(),
      currency: z.string(),
      frequency: z.enum(["MONTHLY", "YEARLY"]),
      billingDay: z.number().int(),
      billingMonth: z.number().int().nullable(),
      isActive: z.boolean(),
      accountId: z.string(),
      accountName: z.string(),
      accountCurrency: z.string(),
      categoryId: z.string().nullable(),
      categoryLabel: z.string().nullable(),
      nextChargeAt: isoDate.nullable(),
      monthStatus: z.enum(["PAID", "PENDING"]).nullable(),
      paidAt: isoDate.nullable(),
      accountRate: z.number().nullable(),
    })
  ),
  summary: z.object({ activeTotal: z.number(), paidTotal: z.number(), pendingTotal: z.number() }),
  realBalance: z.number(),
  rates: ratesInfo,
});

/** Fila de WishlistItem tal cual (POST/PATCH) */
export const wishlistRow = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string(),
  url: z.string().nullable(),
  price: decimal,
  currency: z.string().length(3),
  previousPrice: decimal.nullable(),
  targetPrice: decimal.nullable(),
  priceUpdatedAt: isoDate,
  purchasedAt: isoDate.nullable(),
  createdAt: isoDate,
  updatedAt: isoDate,
});

export const wishlist = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      url: z.string().nullable(),
      price: z.number(),
      currency: z.string(),
      previousPrice: z.number().nullable(),
      targetPrice: z.number().nullable(),
      priceUpdatedAt: isoDate,
      purchased: z.boolean(),
      purchasedAt: isoDate.nullable(),
    })
  ),
  summary: z.object({ pendingCount: z.number().int(), total: z.number(), atTargetCount: z.number().int() }),
  rates: ratesInfo,
});

const unrecorded = z.object({ net: z.number(), count: z.number().int() });

export const dashboard = z.object({
  balance: z.object({
    cashAvailable: z.number(),
    creditUsed: z.number(),
    subscriptionsPending: z.number(),
    msiMonthlyTotal: z.number(),
    realBalance: z.number(),
    creditUsagePercent: z.number(),
    accountSubtotals: z.record(z.string(), z.number()),
    accountTypes: z.array(
      z.object({
        type: z.string(),
        count: z.number().int(),
        archived: z.number().int(),
        subtotal: z.number(),
        currencies: z.array(z.string()),
      })
    ),
  }),
  events: z.array(
    z.object({
      accountId: z.string(),
      accountName: z.string(),
      type: z.enum(["cutoff", "payment"]),
      date: isoDate,
      daysUntil: z.number().int(),
      balance: z.number(),
      currency: z.string().length(3),
    })
  ),
  period: z.object({ year: z.number().int(), month: z.number().int(), day: z.number().int() }),
  previous: z.object({ income: z.number(), expense: z.number() }),
  flow: z.array(
    z.object({
      day: z.number().int(),
      income: z.number(),
      expense: z.number(),
      incomeCum: z.number(),
      expenseCum: z.number(),
    })
  ),
  unrecorded,
  rates: ratesInfo,
});

const categoryTotal = z.object({
  categoryId: z.string(),
  categoryName: z.string(),
  color: z.string().nullable(),
  icon: z.string().nullable(),
  total: z.number(),
  count: z.number().int(),
  percent: z.number(),
  children: z.array(
    z.object({
      categoryId: z.string(),
      categoryName: z.string(),
      color: z.string().nullable(),
      total: z.number(),
      count: z.number().int(),
      percent: z.number(),
      isRootOnly: z.boolean(),
    })
  ),
});

export const report = z.object({
  expenses: z.array(categoryTotal),
  incomes: z.array(categoryTotal),
  unrecorded,
  rates: ratesInfo,
});

export const ratesSnapshot = z.object({
  base: z.string().length(3),
  provider: z.string(),
  rates: z.array(z.object({ quote: z.string(), rate: z.number(), fetchedAt: isoDate })),
});

export const currencyForm = z.object({
  initialPrimary: z.string(),
  initialSecondary: z.array(z.string()),
  initialProvider: z.string(),
  defaultProvider: z.string(),
  initialUrl: z.string().nullable(),
  initialManualRates: z.unknown(),
  hasBanxicoToken: z.boolean(),
  serverBanxicoToken: z.boolean(),
  inUse: z.array(z.string()),
});

export const adminStats = z.object({
  users: z.number().int(),
  activeUsers: z.number().int(),
  invitedUsers: z.number().int(),
  accounts: z.number().int(),
  transactions: z.number().int(),
  subscriptions: z.number().int(),
  attachments: z.object({ count: z.number().int(), bytes: z.number().int() }),
});

export const adminUsers = z.object({
  users: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      email: z.string(),
      role: z.enum(["USER", "ADMIN"]),
      isActive: z.boolean(),
      createdAt: isoDate,
      accounts: z.number().int(),
      transactions: z.number().int(),
      invitePending: z.boolean(),
      mustChangePassword: z.boolean(),
      lastAccessAt: isoDate.nullable(),
      isSystem: z.boolean(),
      isSelf: z.boolean(),
    })
  ),
  canEmail: z.boolean(),
});

export const adminSettings = z.object({
  allowRegistration: z.boolean(),
  updated: z.object({ at: isoDate, byName: z.string() }).nullable(),
  mail: z
    .object({ host: z.string(), port: z.number(), secure: z.boolean(), from: z.string() })
    .nullable(),
  mailTestDefaultTo: z.string(),
});

export const importPreview = z.object({
  totalAccounts: z.number().int(),
  totalTransactions: z.number().int(),
  totalSubscriptions: z.number().int(),
  totalCategories: z.number().int(),
  totalAttachments: z.number().int(),
  attachmentsDisabled: z.boolean(),
  duplicates: z.object({
    accounts: z.array(z.unknown()),
    subscriptions: z.array(z.unknown()),
    categories: z.array(z.unknown()),
  }),
  errors: z.array(z.string()),
  scope: z.enum(["user", "global"]),
});

import type { Prisma } from "@prisma/client";
import { prisma } from "@finanzas/api/lib/db";
import { defaultCategories } from "../../prisma/default-categories";
import { excludeInstallments } from "@finanzas/api/lib/msi-installments";
import { excludeInternal } from "@finanzas/api/lib/internal-categories";
import type { Converter } from "@finanzas/shared/converter";

/**
 * Crea las categorías predeterminadas para un usuario recién registrado.
 * Idempotente: si el usuario ya tiene categorías, no hace nada.
 */
export async function seedDefaultCategories(userId: string): Promise<void> {
  const existing = await prisma.category.count({
    where: { userId, kind: { not: "INTERNAL" } },
  });
  if (existing > 0) return;

  for (const cat of defaultCategories) {
    const parent = await prisma.category.create({
      data: {
        userId,
        name: cat.name,
        kind: cat.kind,
        color: cat.color,
        icon: cat.icon,
        parentId: null,
      },
    });

    for (const child of cat.children) {
      await prisma.category.create({
        data: {
          userId,
          name: child.name,
          // Tipo y color se heredan de la principal
          kind: cat.kind,
          color: cat.color,
          icon: child.icon ?? cat.icon,
          parentId: parent.id,
        },
      });
    }
  }
}

/**
 * Lista las categorías del usuario en forma de árbol, con conteo de uso:
 * [
 *   { id, name, color, icon, kind, usageCount, children: [...] },
 *   ...
 * ]
 */
export type CategoryNode = {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  kind: "INCOME" | "EXPENSE" | "INTERNAL";
  parentId: string | null;
  /** No sale en los selectores; sus movimientos siguen contando */
  hidden: boolean;
  usageCount: number;
  children: CategoryNode[];
};

export async function getCategoryTree(
  userId: string,
  kindFilter?: "INCOME" | "EXPENSE"
): Promise<CategoryNode[]> {
  const [all, usage] = await Promise.all([
    prisma.category.findMany({
      where: { userId },
      orderBy: { name: "asc" },
    }),
    // Cuenta movimientos por categoría (incluye la propia y sus hijos)
    prisma.transaction.groupBy({
      by: ["categoryId"],
      where: { userId, categoryId: { not: null } },
      _count: { _all: true },
    }),
  ]);

  const usageById = new Map<string, number>();
  for (const u of usage) {
    if (u.categoryId) {
      usageById.set(u.categoryId, u._count._all);
    }
  }

  const filtered = kindFilter
    ? all.filter((c) => c.kind === kindFilter)
    : all;

  const byId = new Map<string, CategoryNode>();
  for (const c of filtered) {
    byId.set(c.id, {
      id: c.id,
      name: c.name,
      color: c.color,
      icon: c.icon,
      kind: c.kind,
      parentId: c.parentId,
      hidden: c.hidden,
      usageCount: usageById.get(c.id) ?? 0,
      children: [],
    });
  }

  const roots: CategoryNode[] = [];
  for (const node of byId.values()) {
    if (node.parentId && byId.has(node.parentId)) {
      byId.get(node.parentId)!.children.push(node);
      // Sumar uso del hijo al padre (para que "Eliminar" sepa que hay uso)
      const parent = byId.get(node.parentId)!;
      parent.usageCount += node.usageCount;
    } else {
      roots.push(node);
    }
  }

  return roots;
}

/**
 * Suma de gastos/ingresos agrupados por categoría raíz (incluye subcategorías).
 * Devuelve un array ordenado de mayor a menor.
 */
export type CategoryTotal = {
  categoryId: string;
  categoryName: string;
  color: string | null;
  icon: string | null;
  total: number;
  count: number;
  percent: number;
  /** Desglose por subcategoría; `percent` es sobre el total de la raíz */
  children: CategoryTotalChild[];
};

export type CategoryTotalChild = {
  categoryId: string;
  categoryName: string;
  color: string | null;
  total: number;
  count: number;
  percent: number;
  /** Movimientos asignados directo a la raíz, sin subcategoría */
  isRootOnly: boolean;
};

type CategoryRefWithParent = {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  parent: { id: string; name: string; color: string | null; icon: string | null } | null;
} | null;

/** Nombre de la fila para los movimientos asignados directo a la categoría raíz */
export const ROOT_ONLY_LABEL = "Sin subcategoría";

/**
 * Agrupa movimientos por categoría raíz y, dentro de cada una, por
 * subcategoría. Los asignados directo a la raíz van en «Sin subcategoría».
 */
export function groupByRootCategory(
  txs: { amount: number | string | { toString(): string }; categoryRef: CategoryRefWithParent }[]
): CategoryTotal[] {
  type Bucket = { name: string; color: string | null; total: number; count: number };
  type ChildBucket = Bucket & { isRootOnly: boolean };
  const byRoot = new Map<
    string,
    Bucket & { icon: string | null; children: Map<string, ChildBucket> }
  >();

  for (const tx of txs) {
    const cat = tx.categoryRef;
    // Si es subcategoría, subir al padre
    const rootCat = cat ? cat.parent ?? cat : null;
    const key = rootCat?.id ?? "__uncategorized__";
    const amount = Number(tx.amount);

    let root = byRoot.get(key);
    if (!root) {
      root = {
        name: rootCat?.name ?? "Sin categoría",
        color: rootCat?.color ?? null,
        icon: rootCat?.icon ?? null,
        total: 0,
        count: 0,
        children: new Map(),
      };
      byRoot.set(key, root);
    }
    root.total += amount;
    root.count += 1;

    if (!cat) continue;
    const isSub = cat.parent !== null;
    const childKey = isSub ? cat.id : `${cat.id}:root`;
    let child = root.children.get(childKey);
    if (!child) {
      child = {
        name: isSub ? cat.name : ROOT_ONLY_LABEL,
        color: isSub ? cat.color ?? root.color : root.color,
        total: 0,
        count: 0,
        isRootOnly: !isSub,
      };
      root.children.set(childKey, child);
    }
    child.total += amount;
    child.count += 1;
  }

  const totalSum = Array.from(byRoot.values()).reduce((s, x) => s + x.total, 0);

  return Array.from(byRoot.entries())
    .map(([categoryId, v]) => ({
      categoryId,
      categoryName: v.name,
      color: v.color,
      icon: v.icon,
      total: v.total,
      count: v.count,
      percent: totalSum > 0 ? (v.total / totalSum) * 100 : 0,
      children: Array.from(v.children.entries())
        .map(([childId, c]) => ({
          categoryId: childId,
          categoryName: c.name,
          color: c.color,
          total: c.total,
          count: c.count,
          percent: v.total > 0 ? (c.total / v.total) * 100 : 0,
          isRootOnly: c.isRootOnly,
        }))
        .sort((a, b) => b.total - a.total),
    }))
    .sort((a, b) => b.total - a.total);
}

export async function getCategoryTotals(params: {
  userId: string;
  type: "INCOME" | "EXPENSE";
  from?: Date;
  to?: Date;
  converter: Converter;
}): Promise<CategoryTotal[]> {
  const { userId, type, from, to, converter } = params;

  // Los ajustes de balance no son ingresos ni gastos reales
  const where: Prisma.TransactionWhereInput = { userId, type, ...excludeInternal, ...excludeInstallments };
  if (from || to) where.date = { gte: from, lte: to };

  const txs = await prisma.transaction.findMany({
    where,
    select: {
      amount: true,
      account: { select: { currency: true } },
      categoryRef: { include: { parent: true } },
    },
  });

  return groupByRootCategory(
    txs.map((tx) => ({
      amount: converter.toBase(Number(tx.amount), tx.account.currency),
      categoryRef: tx.categoryRef,
    }))
  );
}

/**
 * Devuelve el gasto/ingreso del mes por subcategoría, dado un parentId.
 * Usado para mostrar el desglose en el panel derecho de /categories.
 *
 * Si type === undefined, devuelve ambos tipos (gastos e ingresos).
 */
export type SubcategoryStat = {
  subcategoryId: string;
  subcategoryName: string;
  color: string | null;
  count: number;
  total: number;
  byType: { INCOME: number; EXPENSE: number };
};

export async function getSubcategoryStats(params: {
  userId: string;
  parentId: string;
  type?: "INCOME" | "EXPENSE";
  from?: Date;
  to?: Date;
  converter: Converter;
}): Promise<SubcategoryStat[]> {
  const { userId, parentId, type, from, to, converter } = params;

  const where: Prisma.TransactionWhereInput = { userId, categoryRef: { parentId }, ...excludeInstallments };
  if (type) where.type = type;
  if (from || to) where.date = { gte: from, lte: to };

  const txs = await prisma.transaction.findMany({
    where,
    include: { categoryRef: true, account: { select: { currency: true } } },
  });

  const bySub = new Map<
    string,
    {
      name: string;
      color: string | null;
      total: number;
      count: number;
      byType: { INCOME: number; EXPENSE: number };
    }
  >();

  for (const tx of txs) {
    const sub = tx.categoryRef;
    if (!sub) continue;
    const txType = tx.type as "INCOME" | "EXPENSE";
    const amount = converter.toBase(Number(tx.amount), tx.account.currency);
    const existing = bySub.get(sub.id);
    if (existing) {
      existing.total += amount;
      existing.count += 1;
      existing.byType[txType] += amount;
    } else {
      bySub.set(sub.id, {
        name: sub.name,
        color: sub.color,
        total: amount,
        count: 1,
        byType: { INCOME: 0, EXPENSE: 0, [txType]: amount },
      });
    }
  }

  return Array.from(bySub.entries())
    .map(([id, v]) => ({
      subcategoryId: id,
      subcategoryName: v.name,
      color: v.color,
      total: v.total,
      count: v.count,
      byType: v.byType,
    }))
    .sort((a, b) => b.total - a.total);
}

/**
 * Devuelve los totales del mes agrupados por **categoría raíz** (parent),
 * para todos los tipos del usuario en UNA sola query. Esto evita N+1.
 *
 * Devuelve un Map<subcategoryId, {total, count}> y un Map<parentId, totalAcumulado>.
 * Cada subcategoría incluye además desglose por tipo (income/expense).
 */
export async function getMonthlyTotalsByRoot(params: {
  userId: string;
  from?: Date;
  to?: Date;
  converter: Converter;
}): Promise<{
  bySubcategory: Map<
    string,
    {
      name: string;
      color: string | null;
      total: number;
      count: number;
      parentId: string | null;
      /** Desglose por tipo de movimiento */
      byType: { INCOME: number; EXPENSE: number };
    }
  >;
  byParent: Map<string, number>;
}> {
  const { userId, from, to, converter } = params;

  const dateWhere: Prisma.DateTimeFilter = {};
  if (from) dateWhere.gte = from;
  if (to) dateWhere.lte = to;

  const txs = await prisma.transaction.findMany({
    where: {
      userId,
      type: { in: ["INCOME", "EXPENSE"] },
      ...(Object.keys(dateWhere).length > 0 ? { date: dateWhere } : {}),
      categoryRef: { isNot: null },
      ...excludeInstallments,
    },
    select: {
      type: true,
      amount: true,
      account: { select: { currency: true } },
      categoryRef: {
        select: {
          id: true,
          name: true,
          color: true,
          parent: { select: { id: true } },
        },
      },
    },
  });

  const bySubcategory = new Map<
    string,
    {
      name: string;
      color: string | null;
      total: number;
      count: number;
      parentId: string | null;
      byType: { INCOME: number; EXPENSE: number };
    }
  >();
  const byParent = new Map<string, number>();

  for (const tx of txs) {
    const sub = tx.categoryRef;
    if (!sub) continue;

    const parent = sub.parent ?? sub;
    const parentId = parent.id;
    const amount = converter.toBase(Number(tx.amount), tx.account.currency);
    const txType = tx.type as "INCOME" | "EXPENSE";

    // Acumular por subcategoría
    const existing = bySubcategory.get(sub.id);
    if (existing) {
      existing.total += amount;
      existing.count += 1;
      existing.byType[txType] += amount;
    } else {
      bySubcategory.set(sub.id, {
        name: sub.name,
        color: sub.color,
        total: amount,
        count: 1,
        parentId,
        byType: { INCOME: 0, EXPENSE: 0, [txType]: amount },
      });
    }

    // Acumular por raíz
    byParent.set(parentId, (byParent.get(parentId) ?? 0) + amount);
  }

  return { bySubcategory, byParent };
}
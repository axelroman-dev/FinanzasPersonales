import type { CategoryKind } from "@finanzas/client/category-kind";

/** Datos de una categoría existente para editarla */
export type CatFormData = {
  id: string;
  name: string;
  kind: CategoryKind;
  color: string | null;
  icon: string | null;
  parentId: string | null;
};

/** Color e icono de la principal: la subcategoría usa ese color */
export type ParentInfo = { color: string | null; icon: string | null };

/** Categoría principal tal como la muestra el panel derecho */
export type SelectedCategory = {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  kind: CategoryKind;
  /** Movimientos de la categoría y sus subcategorías */
  usageCount: number;
};

export type Subcategory = {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  usageCount: number;
};

export type SubcategoryStat = {
  subcategoryId: string;
  subcategoryName: string;
  color: string | null;
  count: number;
  total: number;
  byType: { INCOME: number; EXPENSE: number };
};

export type CatNode = {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  kind: "INCOME" | "EXPENSE" | "INTERNAL";
  usageCount: number;
  children: CatNode[];
};

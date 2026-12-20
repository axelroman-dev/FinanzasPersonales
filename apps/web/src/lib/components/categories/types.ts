import type { CategoryNode } from "@finanzas/api/lib/categories";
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

/** Categoría principal que el usuario puede editar (las internas no) */
export type RootCategory = CategoryNode & { kind: CategoryKind };

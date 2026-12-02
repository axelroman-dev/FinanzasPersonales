"use client";

import { useSearchParams } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, FolderTree } from "lucide-react";
import { CategoryDialog } from "@/components/categories/category-dialog";
import { CategorySidebar } from "@/components/categories/category-sidebar";
import { SubcategoryTable } from "@/components/categories/subcategory-table";
import { PageError, PageSkeleton } from "@/components/shared/page-states";
import { useCategories, useCategoryMonthTotals, useMe } from "@/lib/api/queries";

/** Página de Categorías: lee de la API (ver lib/queries/categories) */
export function CategoriesView() {
  const searchParams = useSearchParams();
  const me = useMe();
  const categories = useCategories();
  const monthTotals = useCategoryMonthTotals();

  const error = me.error ?? categories.error ?? monthTotals.error;
  if (error) return <PageError what="las categorías" error={error} />;
  if (!me.data || !categories.data || !monthTotals.data) return <PageSkeleton />;

  const fullTree = categories.data;
  const totals = monthTotals.data;

  // Las categorías internas las gestiona el sistema: no se muestran aquí
  const tree = fullTree.filter(
    (c): c is typeof c & { kind: Exclude<typeof c.kind, "INTERNAL"> } =>
      c.kind !== "INTERNAL"
  );

  // monthlyTotals: total por categoría raíz (ya calculado en una sola pasada)
  const monthlyTotals: Record<string, number> = {};
  for (const cat of tree) {
    monthlyTotals[cat.id] = totals.byParent[cat.id] ?? 0;
  }

  // Sin categorías → estado vacío
  if (tree.length === 0) {
    return (
      <div className="p-4 sm:p-6 md:p-8 max-w-5xl mx-auto">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Categorías</h1>
            <p className="text-muted-foreground">
              Organiza tus ingresos y gastos para entender mejor tus finanzas
            </p>
          </div>
          <CategoryDialog mode="create" parentId={null}>
            <Button>
              <Plus className="h-4 w-4" />
              Nueva categoría
            </Button>
          </CategoryDialog>
        </div>

        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center p-12 text-center">
            <FolderTree className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No tienes categorías</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Crea categorías para clasificar tus movimientos
            </p>
            <CategoryDialog mode="create" parentId={null}>
              <Button>
                <Plus className="h-4 w-4" />
                Crear primera categoría
              </Button>
            </CategoryDialog>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Categoría seleccionada
  const selectedId = searchParams.get("selected") ?? tree[0]?.id ?? null;
  const selected = tree.find((c) => c.id === selectedId) ?? null;

  // Stats de las subcategorías de la seleccionada (filtradas de los totales ya calculados)
  const selectedSubStats = selected
    ? totals.bySubcategory.filter((s) => s.parentId === selected.id)
    : [];

  return (
    <div className="p-4 sm:p-6 md:p-8 max-w-7xl mx-auto">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Categorías</h1>
          <p className="text-muted-foreground">
            Selecciona una categoría para ver y editar sus subcategorías
          </p>
        </div>
        <CategoryDialog mode="create" parentId={null}>
          <Button>
            <Plus className="h-4 w-4" />
            Nueva categoría
          </Button>
        </CategoryDialog>
      </div>

      {/* minmax(0,…): sin él, la tabla ancha estira la columna más allá de la pantalla */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[260px_minmax(0,1fr)]">
        {/* Sidebar (en móvil y tablet, selector desplegable) */}
        <aside className="min-w-0 xl:sticky xl:top-6 xl:self-start">
          <CategorySidebar
            categories={tree}
            selectedId={selectedId}
            monthlyTotals={monthlyTotals}
            currency={me.data.primaryCurrency}
          />
        </aside>

        {/* Panel derecho */}
        {selected ? (
          <SubcategoryTable
            category={{
              id: selected.id,
              name: selected.name,
              color: selected.color,
              icon: selected.icon,
              kind: selected.kind,
              usageCount: selected.usageCount,
            }}
            subcategories={selected.children.map((s) => ({
              id: s.id,
              name: s.name,
              color: s.color,
              icon: s.icon,
              usageCount: s.usageCount,
            }))}
            monthlyStats={selectedSubStats}
            currency={me.data.primaryCurrency}
          />
        ) : (
          <Card>
            <CardContent className="flex flex-col items-center justify-center p-12 text-center">
              <FolderTree className="h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-sm text-muted-foreground">
                Selecciona una categoría del panel izquierdo para ver sus
                subcategorías
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
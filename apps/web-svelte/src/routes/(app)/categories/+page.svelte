<script lang="ts">
  import { FolderTree, Plus } from "@lucide/svelte";
  import { page } from "$app/state";
  import CategoryDialog from "#lib/components/categories/CategoryDialog.svelte";
  import CategorySidebar from "#lib/components/categories/CategorySidebar.svelte";
  import SubcategoryTable from "#lib/components/categories/SubcategoryTable.svelte";
  import PageError from "#lib/components/shared/PageError.svelte";
  import PageSkeleton from "#lib/components/shared/PageSkeleton.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import Card from "#lib/components/ui/Card.svelte";
  import { createCategories, createCategoryMonthTotals, createMe } from "#lib/queries.ts";

  /** Página de Categorías: lee de la API (ver lib/queries/categories de la API) */
  const me = createMe();
  const categories = createCategories();
  const monthTotals = createCategoryMonthTotals();

  const error = $derived(me.error ?? categories.error ?? monthTotals.error);

  // Las categorías internas las gestiona el sistema: no se muestran aquí
  const tree = $derived(
    (categories.data ?? []).filter(
      (c): c is typeof c & { kind: "INCOME" | "EXPENSE" } => c.kind !== "INTERNAL"
    )
  );
  // Total del mes por categoría raíz (ya calculado en una sola pasada)
  const monthlyTotals = $derived(
    Object.fromEntries(tree.map((c) => [c.id, monthTotals.data?.byParent[c.id] ?? 0]))
  );
  const selectedId = $derived(page.url.searchParams.get("selected") ?? tree[0]?.id ?? null);
  const selected = $derived(tree.find((c) => c.id === selectedId) ?? null);
  // Stats de las subcategorías de la seleccionada (de los totales ya calculados)
  const selectedSubStats = $derived(
    selected ? (monthTotals.data?.bySubcategory ?? []).filter((s) => s.parentId === selected.id) : []
  );
</script>

{#snippet header(subtitle: string)}
  <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-6">
    <div>
      <h1 class="text-2xl sm:text-3xl font-bold tracking-tight">Categorías</h1>
      <p class="text-muted-foreground">{subtitle}</p>
    </div>
    <CategoryDialog mode="create" parentId={null}>
      {#snippet trigger(props)}
        <Button {...props}><Plus class="h-4 w-4" />Nueva categoría</Button>
      {/snippet}
    </CategoryDialog>
  </div>
{/snippet}

{#if error}
  <PageError what="las categorías" {error} />
{:else if !me.data || !categories.data || !monthTotals.data}
  <PageSkeleton />
{:else if tree.length === 0}
  <div class="p-4 sm:p-6 md:p-8 max-w-5xl mx-auto">
    {@render header("Organiza tus ingresos y gastos para entender mejor tus finanzas")}
    <Card class="border-dashed">
      <div class="flex flex-col items-center justify-center p-12 text-center">
        <FolderTree class="h-12 w-12 text-muted-foreground mb-4" />
        <h3 class="text-lg font-semibold mb-2">No tienes categorías</h3>
        <p class="text-sm text-muted-foreground mb-4">Crea categorías para clasificar tus movimientos</p>
        <CategoryDialog mode="create" parentId={null}>
          {#snippet trigger(props)}
            <Button {...props}><Plus class="h-4 w-4" />Crear primera categoría</Button>
          {/snippet}
        </CategoryDialog>
      </div>
    </Card>
  </div>
{:else}
  <div class="p-4 sm:p-6 md:p-8 max-w-7xl mx-auto">
    {@render header("Selecciona una categoría para ver y editar sus subcategorías")}

    <!-- minmax(0,…): sin él, la tabla ancha estira la columna más allá de la pantalla -->
    <div class="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[260px_minmax(0,1fr)]">
      <!-- Sidebar (en móvil y tablet, selector desplegable) -->
      <aside class="min-w-0 xl:sticky xl:top-6 xl:self-start">
        <CategorySidebar categories={tree} {selectedId} {monthlyTotals} currency={me.data.primaryCurrency} />
      </aside>

      {#if selected}
        <!-- La llave remonta la tabla al cambiar de categoría (estado de "ocultar" incluido) -->
        {#key selected.id}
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
        {/key}
      {:else}
        <Card>
          <div class="flex flex-col items-center justify-center p-12 text-center">
            <FolderTree class="h-12 w-12 text-muted-foreground mb-4" />
            <p class="text-sm text-muted-foreground">
              Selecciona una categoría del panel izquierdo para ver sus subcategorías
            </p>
          </div>
        </Card>
      {/if}
    </div>
  </div>
{/if}

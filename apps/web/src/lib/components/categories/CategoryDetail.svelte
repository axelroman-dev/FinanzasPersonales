<script lang="ts">
  import { ChevronLeft, Plus } from "@lucide/svelte";
  import type { CategoryMonthTotalsDTO } from "@finanzas/api/lib/queries/categories";
  import { goto } from "$app/navigation";
  import { percentChange } from "#lib/components/dashboard/dashboard.ts";
  import { monthsRange } from "#lib/components/reports/range.ts";
  import Amount from "#lib/components/shared/Amount.svelte";
  import CategoryIcon from "#lib/components/shared/CategoryIcon.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import { formatMoney } from "#lib/money.ts";
  import { useRefreshData } from "#lib/queries.ts";
  import { removeCategory, setHidden } from "./actions.ts";
  import CategoryDialog from "./CategoryDialog.svelte";
  import SubcategoryRow from "./SubcategoryRow.svelte";
  import type { RootCategory } from "./types.ts";

  /** Una categoría principal: su mes, sus subcategorías y lo que se puede hacer con ella */
  let {
    category,
    categories,
    month,
    currency,
  }: {
    category: RootCategory;
    categories: RootCategory[];
    month: CategoryMonthTotalsDTO;
    currency: string;
  } = $props();

  const refreshData = useRefreshData();
  let pending = $state(false);
  let showHidden = $state(false);

  const isExpense = $derived(category.kind === "EXPENSE");
  const summary = $derived(month.summaries[category.id] ?? { total: 0, count: 0, previous: 0, average: null });
  const change = $derived(percentChange(summary.total, summary.previous));
  const monthTotal = $derived(month.totals[category.kind]);
  // Entre las de su tipo, contando las ocultas, que también suman
  const rank = $derived(
    1 + categories.filter((c) => c.kind === category.kind && (month.summaries[c.id]?.total ?? 0) > summary.total).length
  );
  const lastMonth = $derived(
    new Date(month.period.year, month.period.month - 2, 1).toLocaleDateString("es-MX", { month: "short" }).replace(".", "")
  );

  const amounts = $derived(new Map(month.bySubcategory.map((s) => [s.subcategoryId, s.byType[category.kind]])));
  const amountOf = (id: string) => amounts.get(id) ?? 0;
  const subs = $derived([...category.children].sort((a, b) => amountOf(b.id) - amountOf(a.id)));
  const visible = $derived(subs.filter((s) => !s.hidden));
  const hidden = $derived(subs.filter((s) => s.hidden));
  // Movimientos viejos asignados a la principal misma
  const ownAmount = $derived(amountOf(category.id));

  const movementsHref = $derived(
    `/transactions/?${new URLSearchParams({
      categoryId: category.id,
      type: category.kind,
      ...monthsRange(1, new Date(month.period.year, month.period.month - 1, 1)),
    })}`
  );

  async function toggleHidden() {
    pending = true;
    const ok = await setHidden(category, !category.hidden);
    pending = false;
    if (ok) refreshData();
  }

  async function remove() {
    pending = true;
    const result = await removeCategory(category);
    pending = false;
    if (result === "deleted") goto("/categories/");
    if (result) refreshData();
  }
</script>

<section aria-labelledby="category-name" class="space-y-7 lg:rounded-xl lg:border lg:p-5 xl:p-7">
  <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-4">
    <div class="flex min-w-0 items-center gap-3">
      <a
        href="/categories/"
        aria-label="Volver a Categorías"
        class="-ml-2.5 flex h-11 w-9 shrink-0 items-center justify-center text-muted-foreground lg:hidden"
      >
        <ChevronLeft class="h-5 w-5" />
      </a>
      <CategoryIcon icon={category.icon} color={category.color} size="lg" class="rounded-[10px] lg:h-11 lg:w-11 lg:rounded-xl" />
      <div class="min-w-0">
        <h2 id="category-name" class="break-words text-[22px] font-semibold leading-tight tracking-[-0.01em]">{category.name}</h2>
        {#if category.hidden}<p class="text-[13px] text-subtle">Oculta: no sale al registrar movimientos</p>{/if}
      </div>
    </div>
    <div class="flex flex-wrap gap-2">
      <CategoryDialog mode="edit" category={{ ...category, parentId: null }}>
        {#snippet trigger(props)}
          <Button {...props} variant="outline" size="sm" aria-label="Editar categoría">Editar</Button>
        {/snippet}
      </CategoryDialog>
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        onclick={toggleHidden}
        aria-label={category.hidden ? "Mostrar categoría" : "Ocultar categoría"}
      >
        {category.hidden ? "Mostrar" : "Ocultar"}
      </Button>
      <Button
        variant="outline"
        size="sm"
        disabled={pending}
        onclick={remove}
        aria-label="Eliminar categoría"
        class="text-destructive hover:text-destructive"
      >
        Eliminar
      </Button>
    </div>
  </div>

  <dl class="grid grid-cols-2 gap-x-4 gap-y-5 xl:grid-cols-3">
    <div class="min-w-0 space-y-1 max-xl:col-span-2">
      <dt class="text-[13px] text-subtle">Este mes</dt>
      <dd class="space-y-1">
        <Amount value={summary.total} {currency} class="block break-words text-[32px] font-semibold leading-10 tracking-[-0.02em] lg:text-2xl lg:leading-10" />
        <p class="text-[13px] text-subtle">
          {#if change !== null}
            <!-- Verde solo si es buena noticia; gastar más no es una alerta -->
            <span class={(isExpense ? change < 0 : change > 0) ? "text-success" : ""}>
              {change < 0 ? "↓" : "↑"} {Math.abs(change).toFixed(1)}%
            </span>
            vs. los mismos días de {lastMonth}
          {:else}
            Sin {isExpense ? "gastos" : "ingresos"} en los mismos días de {lastMonth}
          {/if}
        </p>
      </dd>
    </div>
    <div class="min-w-0 space-y-1">
      <dt class="text-[13px] text-subtle">{isExpense ? "Del gasto total" : "Del ingreso total"}</dt>
      <dd class="space-y-1">
        <p class="text-xl font-semibold tabular-nums leading-8 tracking-[-0.02em] lg:text-2xl lg:leading-10">
          {monthTotal > 0 ? `${((summary.total / monthTotal) * 100).toFixed(1)}%` : "—"}
        </p>
        {#if summary.total > 0}<p class="text-[13px] text-subtle">{rank}.º lugar</p>{/if}
      </dd>
    </div>
    <div class="min-w-0 space-y-1">
      <dt class="text-[13px] text-subtle">Promedio 3 meses</dt>
      <dd class="space-y-1">
        <p class="break-words text-xl font-semibold tabular-nums leading-8 tracking-[-0.02em] lg:text-2xl lg:leading-10">
          {summary.average === null ? "—" : formatMoney(summary.average, currency)}
        </p>
        {#if summary.count > 0}
          <a href={movementsHref} class="text-[13px] text-primary hover:underline">
            {summary.count === 1 ? "1 movimiento" : `${summary.count} movimientos`} este mes
          </a>
        {/if}
      </dd>
    </div>
  </dl>

  <div>
    <h3 class="pb-2 text-xs font-semibold uppercase tracking-[0.08em] text-subtle">Subcategorías</h3>
    {#if category.children.length === 0}
      <p class="py-2 text-[15px] text-muted-foreground">
        {category.name} aún no tiene subcategorías. Agrega una para poder asignarle movimientos.
      </p>
    {/if}
    <ul class="divide-y">
      {#each visible as sub (sub.id)}
        <SubcategoryRow {sub} {category} amount={amountOf(sub.id)} total={summary.total} {currency} />
      {/each}
      {#if ownAmount > 0}
        <li class="flex min-h-12 items-center justify-between gap-3 py-2 text-[15px] text-muted-foreground">
          <span class="italic">Sin subcategoría</span>
          <span class="tabular-nums">{formatMoney(ownAmount, currency)}</span>
        </li>
      {/if}
    </ul>
    {#if hidden.length > 0}
      <button
        type="button"
        aria-expanded={showHidden}
        onclick={() => (showHidden = !showHidden)}
        class="flex min-h-11 w-full items-center justify-between border-t text-[15px] text-subtle hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        <span>{hidden.length === 1 ? "1 oculta" : `${hidden.length} ocultas`}</span>
        <span>{showHidden ? "Cerrar" : "Mostrar"}</span>
      </button>
      {#if showHidden}
        <ul class="divide-y">
          {#each hidden as sub (sub.id)}
            <SubcategoryRow {sub} {category} amount={amountOf(sub.id)} total={summary.total} {currency} />
          {/each}
        </ul>
      {/if}
    {/if}
    <CategoryDialog mode="create" parentId={category.id} parent={category}>
      {#snippet trigger(props)}
        <Button {...props} variant="ghost" class="-ml-3 mt-2 px-3 text-primary hover:text-primary">
          <Plus class="h-4 w-4" />Agregar subcategoría
        </Button>
      {/snippet}
    </CategoryDialog>
  </div>
</section>

<script lang="ts">
  import { DropdownMenu } from "bits-ui";
  import { Eye, EyeOff, Loader2, MoreHorizontal, SquarePen, Trash2 } from "@lucide/svelte";
  import { apiFetch } from "@finanzas/client/api/client";
  import { cn, formatCurrency } from "@finanzas/client/utils";
  import CategoryIcon from "#lib/components/shared/CategoryIcon.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import DropdownMenuContent from "#lib/components/ui/DropdownMenuContent.svelte";
  import DropdownMenuItem from "#lib/components/ui/DropdownMenuItem.svelte";
  import DropdownMenuSeparator from "#lib/components/ui/DropdownMenuSeparator.svelte";
  import { alert, confirm } from "#lib/confirm.svelte.ts";
  import { useRefreshData } from "#lib/queries.ts";
  import CategoryDialog from "./CategoryDialog.svelte";
  import type { SelectedCategory, Subcategory, SubcategoryStat } from "./types.ts";

  let {
    sub,
    stat,
    category,
    currency,
  }: { sub: Subcategory; stat: SubcategoryStat | undefined; category: SelectedCategory; currency: string } = $props();

  const refreshData = useRefreshData();
  let pending = $state(false);
  let editOpen = $state(false);
  let hidden = $state(false);
  const isProtected = $derived(sub.usageCount > 0);

  const amount = $derived((stat?.byType.EXPENSE ?? 0) + (stat?.byType.INCOME ?? 0));
  const amountColor = $derived(category.kind === "INCOME" ? "text-success" : "text-destructive");

  async function onDelete() {
    if (isProtected) return;
    const ok = await confirm({
      title: `¿Eliminar la subcategoría "${sub.name}"?`,
      description: "Esta acción no se puede deshacer.",
      confirmLabel: "Eliminar",
      destructive: true,
    });
    if (!ok) return;
    pending = true;
    const res = await apiFetch(`/api/categories/${sub.id}`, { method: "DELETE" });
    pending = false;
    if (!res.ok) {
      // p. ej. se le registró un movimiento mientras tanto
      const data = await res.json().catch(() => ({}));
      alert({ title: "No se pudo eliminar", description: data.error || "Error al eliminar" });
      return;
    }
    refreshData();
  }
</script>

<tr class={cn("border-b last:border-0 hover:bg-secondary/30", hidden && "opacity-50")}>
  <td class="px-3 py-2.5 sm:px-4">
    <div class="flex items-center gap-2">
      <!-- Las subcategorías usan siempre el color de su principal -->
      <CategoryIcon icon={sub.icon ?? category.icon} color={category.color} />
      <div class="min-w-0">
        <span class={cn("text-sm font-medium", hidden && "line-through")}>{sub.name}</span>
        <!-- En móvil y tablet las columnas de conteo se ocultan: resumen bajo el nombre -->
        <p class="text-xs text-muted-foreground lg:hidden">
          {stat?.count ?? 0} este mes · {sub.usageCount} en total
        </p>
      </div>
    </div>
  </td>
  <td class="hidden px-4 py-2.5 text-sm text-right tabular-nums text-muted-foreground lg:table-cell">
    {stat?.count ?? 0}
  </td>
  <td class={cn("px-3 py-2.5 text-sm text-right tabular-nums font-medium whitespace-nowrap sm:px-4", amountColor)}>
    {#if amount > 0}
      {formatCurrency(amount, currency)}
    {:else}
      <span class="text-muted-foreground">{formatCurrency(0, currency)}</span>
    {/if}
  </td>
  <td class="hidden px-4 py-2.5 text-sm text-right tabular-nums text-muted-foreground lg:table-cell">
    {#if sub.usageCount > 0}{sub.usageCount}{:else}<span class="text-xs">—</span>{/if}
  </td>
  <td class="px-1 py-2.5 sm:px-4">
    <DropdownMenu.Root>
      <DropdownMenu.Trigger>
        {#snippet child({ props })}
          <Button
            {...props}
            variant="ghost"
            size="icon"
            class="h-7 w-7 hover:bg-secondary"
            disabled={pending}
            aria-label={`Opciones de ${sub.name}`}
          >
            {#if pending}<Loader2 class="h-3.5 w-3.5 animate-spin" />{:else}<MoreHorizontal class="h-3.5 w-3.5" />{/if}
          </Button>
        {/snippet}
      </DropdownMenu.Trigger>
      <DropdownMenuContent align="end" class="w-44">
        <DropdownMenuItem onSelect={() => (editOpen = true)}>
          <SquarePen class="h-4 w-4" />
          Editar
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => (hidden = !hidden)}>
          {#if hidden}
            <Eye class="h-4 w-4" />
            Mostrar
          {:else}
            <EyeOff class="h-4 w-4" />
            Ocultar
          {/if}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={onDelete}
          disabled={isProtected}
          class="text-destructive data-[highlighted]:text-destructive"
        >
          <Trash2 class="h-4 w-4" />
          {isProtected ? `En uso (${sub.usageCount})` : "Eliminar"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu.Root>
    <CategoryDialog
      mode="edit"
      bind:open={editOpen}
      category={{
        id: sub.id,
        name: sub.name,
        kind: category.kind,
        color: sub.color,
        icon: sub.icon,
        parentId: category.id,
      }}
      parent={category}
    />
  </td>
</tr>

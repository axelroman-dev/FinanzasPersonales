<script lang="ts">
  import { DropdownMenu } from "bits-ui";
  import { Loader2, MoreHorizontal, SquarePen, Trash2 } from "@lucide/svelte";
  import { goto } from "$app/navigation";
  import { apiFetch } from "@finanzas/client/api/client";
  import Button from "#lib/components/ui/Button.svelte";
  import DropdownMenuContent from "#lib/components/ui/DropdownMenuContent.svelte";
  import DropdownMenuItem from "#lib/components/ui/DropdownMenuItem.svelte";
  import DropdownMenuSeparator from "#lib/components/ui/DropdownMenuSeparator.svelte";
  import { alert, confirm } from "#lib/confirm.svelte.ts";
  import { useRefreshData } from "#lib/queries.ts";
  import CategoryDialog from "./CategoryDialog.svelte";
  import type { SelectedCategory } from "./types.ts";

  /** Menú de la categoría principal: editarla o eliminarla */
  let { category, subcategoryCount }: { category: SelectedCategory; subcategoryCount: number } = $props();

  const refreshData = useRefreshData();
  let pending = $state(false);
  let editOpen = $state(false);

  // Con movimientos (suyos o de sus subcategorías) no se puede eliminar
  const isProtected = $derived(category.usageCount > 0);

  async function onDelete() {
    if (isProtected) return;
    const ok = await confirm({
      title: `¿Eliminar la categoría "${category.name}"?`,
      description: deleteDescription,
      confirmLabel: "Eliminar categoría",
      destructive: true,
    });
    if (!ok) return;
    pending = true;
    const res = await apiFetch(`/api/categories/${category.id}`, { method: "DELETE" });
    pending = false;
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      alert({ title: "No se pudo eliminar", description: data.error || "Error al eliminar" });
      return;
    }
    goto("/categories/");
    refreshData();
  }
</script>

{#snippet deleteDescription()}
  {#if subcategoryCount > 0}
    <p>Se eliminarán también sus {subcategoryCount} subcategoría(s).</p>
  {/if}
  <p>Esta acción no se puede deshacer.</p>
{/snippet}

<DropdownMenu.Root>
  <DropdownMenu.Trigger>
    {#snippet child({ props })}
      <Button {...props} variant="outline" size="icon" disabled={pending} aria-label="Opciones de categoría">
        {#if pending}<Loader2 class="h-4 w-4 animate-spin" />{:else}<MoreHorizontal class="h-4 w-4" />{/if}
      </Button>
    {/snippet}
  </DropdownMenu.Trigger>
  <DropdownMenuContent align="end" class="w-44">
    <DropdownMenuItem onSelect={() => (editOpen = true)}>
      <SquarePen class="h-4 w-4" />
      Editar categoría
    </DropdownMenuItem>
    <DropdownMenuSeparator />
    <DropdownMenuItem onSelect={onDelete} disabled={isProtected} class="text-destructive data-[highlighted]:text-destructive">
      <Trash2 class="h-4 w-4" />
      {isProtected ? `En uso (${category.usageCount})` : "Eliminar categoría"}
    </DropdownMenuItem>
  </DropdownMenuContent>
</DropdownMenu.Root>

<CategoryDialog
  mode="edit"
  bind:open={editOpen}
  category={{
    id: category.id,
    name: category.name,
    kind: category.kind,
    color: category.color,
    icon: category.icon,
    parentId: null,
  }}
/>

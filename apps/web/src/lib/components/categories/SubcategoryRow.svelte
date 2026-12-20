<script lang="ts">
  import { DropdownMenu } from "bits-ui";
  import { Eye, EyeOff, Loader2, MoreHorizontal, SquarePen, Trash2 } from "@lucide/svelte";
  import type { CategoryNode } from "@finanzas/api/lib/categories";
  import { cn } from "@finanzas/client/utils";
  import CategoryIcon from "#lib/components/shared/CategoryIcon.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import DropdownMenuContent from "#lib/components/ui/DropdownMenuContent.svelte";
  import DropdownMenuItem from "#lib/components/ui/DropdownMenuItem.svelte";
  import DropdownMenuSeparator from "#lib/components/ui/DropdownMenuSeparator.svelte";
  import { formatMoney } from "#lib/money.ts";
  import { useRefreshData } from "#lib/queries.ts";
  import { removeCategory, setHidden } from "./actions.ts";
  import CategoryDialog from "./CategoryDialog.svelte";
  import type { RootCategory } from "./types.ts";

  let {
    sub,
    category,
    amount,
    total,
    currency,
  }: {
    sub: CategoryNode;
    category: RootCategory;
    amount: number;
    /** Lo del mes en toda la categoría */
    total: number;
    currency: string;
  } = $props();

  const refreshData = useRefreshData();
  let pending = $state(false);
  let editOpen = $state(false);
  const share = $derived(total > 0 ? (amount / total) * 100 : 0);

  async function run(action: () => Promise<unknown>) {
    pending = true;
    const changed = await action();
    pending = false;
    if (changed) refreshData();
  }
</script>

<li class="flex items-center gap-2 py-2">
  <div class="min-w-0 flex-1 space-y-2">
    <div class="flex items-center gap-2.5 text-[15px]">
      <!-- Las subcategorías usan siempre el color de su principal -->
      <CategoryIcon icon={sub.icon ?? category.icon} color={category.color} size="sm" />
      <span class={cn("min-w-0 flex-1 break-words", sub.hidden && "text-muted-foreground")}>{sub.name}</span>
      {#if amount > 0}
        <span class="shrink-0 text-[13px] tabular-nums text-subtle">{share.toFixed(0)}%</span>
      {/if}
      <span class={cn("shrink-0 tabular-nums", amount > 0 ? "font-semibold" : "text-subtle")}>
        {formatMoney(amount, currency)}
      </span>
    </div>
    <div class="h-1 overflow-hidden rounded-full bg-secondary">
      <div class="h-full rounded-full" style:background-color={category.color ?? "rgb(var(--subtle))"} style:width="{share}%"></div>
    </div>
  </div>
  <DropdownMenu.Root>
    <DropdownMenu.Trigger>
      {#snippet child({ props })}
        <Button
          {...props}
          variant="ghost"
          size="icon"
          class="-mr-2 h-10 w-10 shrink-0 text-muted-foreground"
          disabled={pending}
          aria-label="Opciones de {sub.name}"
        >
          {#if pending}<Loader2 class="h-4 w-4 animate-spin" />{:else}<MoreHorizontal class="h-4 w-4" />{/if}
        </Button>
      {/snippet}
    </DropdownMenu.Trigger>
    <DropdownMenuContent align="end" class="w-44">
      <DropdownMenuItem onSelect={() => (editOpen = true)}>
        <SquarePen class="h-4 w-4" />
        Editar
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => run(() => setHidden(sub, !sub.hidden))}>
        {#if sub.hidden}<Eye class="h-4 w-4" />Mostrar{:else}<EyeOff class="h-4 w-4" />Ocultar{/if}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        onSelect={() => run(() => removeCategory(sub))}
        class="text-destructive data-[highlighted]:text-destructive"
      >
        <Trash2 class="h-4 w-4" />
        Eliminar
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu.Root>
  <CategoryDialog
    mode="edit"
    bind:open={editOpen}
    category={{ ...sub, kind: category.kind, parentId: category.id }}
    parent={category}
  />
</li>

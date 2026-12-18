<script lang="ts">
  import type { Snippet } from "svelte";
  import { Dialog } from "bits-ui";
  import CategoryForm from "./CategoryForm.svelte";
  import type { CatFormData, ParentInfo } from "./types.ts";

  /**
   * Diálogo para crear o editar una categoría. Con `trigger` lleva su propio
   * botón; sin él se abre desde fuera con `bind:open` (p. ej. desde un menú).
   */
  let {
    mode,
    category,
    parentId,
    parent,
    open = $bindable(false),
    trigger,
  }: {
    mode: "create" | "edit";
    category?: CatFormData;
    parentId?: string | null;
    /** Solo para subcategorías */
    parent?: ParentInfo;
    open?: boolean;
    trigger?: Snippet<[Record<string, unknown>]>;
  } = $props();
</script>

<Dialog.Root bind:open>
  {#if trigger}
    <Dialog.Trigger>
      {#snippet child({ props })}
        {@render trigger(props)}
      {/snippet}
    </Dialog.Trigger>
  {/if}
  {#if open}
    <CategoryForm {mode} {category} {parentId} {parent} onClose={() => (open = false)} />
  {/if}
</Dialog.Root>

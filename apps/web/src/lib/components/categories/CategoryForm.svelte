<script lang="ts">
  import { onMount } from "svelte";
  import { Dialog } from "bits-ui";
  import { Loader2 } from "@lucide/svelte";
  import { apiFetch } from "@finanzas/client/api/client";
  import { CATEGORY_KIND_LABEL, type CategoryKind } from "@finanzas/client/category-kind";
  import CategoryIcon from "#lib/components/shared/CategoryIcon.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import DialogContent from "#lib/components/ui/DialogContent.svelte";
  import Input from "#lib/components/ui/Input.svelte";
  import Label from "#lib/components/ui/Label.svelte";
  import Select from "#lib/components/ui/Select.svelte";
  import { useRefreshData } from "#lib/queries.ts";
  import IconPicker from "./IconPicker.svelte";
  import type { CatFormData, ParentInfo } from "./types.ts";

  /** Formulario de una categoría o subcategoría; se monta cada vez que se abre el diálogo */
  let {
    mode,
    category,
    parentId,
    parent,
    onClose,
  }: {
    mode: "create" | "edit";
    category?: CatFormData;
    parentId?: string | null;
    parent?: ParentInfo;
    onClose: () => void;
  } = $props();

  const COLORS = [
    ["#7c8cf8", "Índigo"],
    ["#e7a35c", "Naranja"],
    ["#5fb7c9", "Turquesa"],
    ["#c98bd9", "Lila"],
    ["#6cc08b", "Verde"],
    ["#d98b8b", "Rosa"],
    ["#b3a46a", "Mostaza"],
    ["#7f9cc0", "Azul"],
    ["#4fb286", "Esmeralda"],
    ["#a3be5c", "Lima"],
    ["#e06c75", "Rojo"],
    ["#8a9099", "Gris"],
  ];

  // Las props no cambian mientras el formulario está abierto
  // svelte-ignore state_referenced_locally
  const cat = category;
  // svelte-ignore state_referenced_locally
  const parentInfo = parent;
  // Las subcategorías heredan el tipo y el color del padre: no se eligen
  // svelte-ignore state_referenced_locally
  const isSubcategory = mode === "create" ? !!parentId : !!cat?.parentId;

  const refreshData = useRefreshData();
  let pending = $state(false);
  let error = $state<string | null>(null);
  let name = $state(cat?.name ?? "");
  let kind = $state<CategoryKind>(cat?.kind ?? "EXPENSE");
  let color = $state<string | null>(cat?.color ?? COLORS[0][0]);
  // Una subcategoría nueva arranca con el icono de su principal
  let icon = $state<string | null>(cat?.icon ?? (isSubcategory ? (parentInfo?.icon ?? null) : null) ?? "category");
  // El que ya tenía se puede volver a elegir, aunque no sea de los de ahora
  const colors =
    cat?.color && !COLORS.some(([c]) => c === cat.color?.toLowerCase()) ? [[cat.color, "Actual"], ...COLORS] : COLORS;
  const shownColor = $derived((isSubcategory ? parentInfo?.color : color) ?? "#8a9099");

  const kindOptions = [
    { value: "EXPENSE", label: CATEGORY_KIND_LABEL.EXPENSE },
    { value: "INCOME", label: CATEGORY_KIND_LABEL.INCOME },
  ];

  // svelte-ignore state_referenced_locally
  const title =
    mode === "create"
      ? isSubcategory
        ? "Nueva subcategoría"
        : "Nueva categoría"
      : isSubcategory
        ? "Editar subcategoría"
        : "Editar categoría";

  // Como Radix: al abrir, el nombre enfocado queda seleccionado para reescribirlo
  onMount(() => {
    const t = setTimeout(() => {
      const input = document.getElementById("name");
      if (input instanceof HTMLInputElement && document.activeElement === input) input.select();
    });
    return () => clearTimeout(t);
  });

  async function onsubmit(e: SubmitEvent) {
    e.preventDefault();
    error = null;
    pending = true;
    try {
      const body: Record<string, unknown> = { name, icon };
      if (!isSubcategory) {
        body.kind = kind;
        body.color = color;
      }
      if (mode === "create") body.parentId = parentId ?? null;
      const res = await apiFetch(mode === "create" ? "/api/categories" : `/api/categories/${cat!.id}`, {
        method: mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = await res.json();
        error = data.error || "Error al guardar";
        return;
      }
      onClose();
      refreshData();
    } catch {
      error = "Error al guardar";
    } finally {
      pending = false;
    }
  }
</script>

<DialogContent sheet>
  <div class="flex flex-col space-y-1.5 text-center sm:text-left">
    <Dialog.Title class="text-lg font-semibold leading-none tracking-tight">{title}</Dialog.Title>
    <Dialog.Description class="sr-only">Nombre, tipo, color e icono</Dialog.Description>
  </div>

  <form {onsubmit} class="flex min-w-0 flex-col gap-4">
    <div class="space-y-2">
      <Label for="name">Nombre</Label>
      <div class="flex items-center gap-2">
        <CategoryIcon {icon} color={shownColor} size="lg" />
        <Input
          id="name"
          bind:value={name}
          placeholder={isSubcategory ? "Ej. Restaurantes" : "Ej. Alimentación"}
          required
          autofocus
        />
      </div>
    </div>

    {#if !isSubcategory}
      <div class="space-y-2">
        <Label>Tipo</Label>
        <Select value={kind} onValueChange={(v) => (kind = v as CategoryKind)} options={kindOptions} />
      </div>

      <div class="space-y-2">
        <Label>Color</Label>
        <div role="group" aria-label="Color" class="flex flex-wrap gap-2.5 sm:gap-1.5">
          {#each colors as [c, label] (c)}
            <button
              type="button"
              onclick={() => (color = c)}
              class="h-10 w-10 rounded-full ring-offset-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-8 sm:w-8 {color?.toLowerCase() ===
              c.toLowerCase()
                ? 'ring-2 ring-foreground'
                : ''}"
              style:background-color={c}
              aria-label={label}
              aria-pressed={color?.toLowerCase() === c.toLowerCase()}
              title={label}
            ></button>
          {/each}
        </div>
        {#if mode === "edit"}
          <p class="text-xs text-muted-foreground">Sus subcategorías usan este mismo color</p>
        {/if}
      </div>
    {/if}

    <div class="space-y-2">
      <Label>Icono</Label>
      <IconPicker value={icon} onChange={(i) => (icon = i)} color={shownColor} />
    </div>

    {#if error}
      <div class="rounded-md bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">{error}</div>
    {/if}

    <div
      data-dialog-actions=""
      class="sticky bottom-0 z-10 -mx-6 mt-auto flex gap-3 border-t bg-background px-6 py-4 max-sm:-mx-5 max-sm:px-5 max-sm:pb-[calc(1rem_+_var(--safe-bottom))] sm:justify-end"
    >
      <Button variant="outline" onclick={onClose}>Cancelar</Button>
      <Button type="submit" disabled={pending} class="flex-1 sm:flex-none">
        {#if pending}<Loader2 class="h-4 w-4 animate-spin" />{/if}
        {mode === "create" ? "Crear" : "Guardar"}
      </Button>
    </div>
  </form>
</DialogContent>

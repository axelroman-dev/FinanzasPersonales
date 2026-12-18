<script lang="ts">
  import { Loader2 } from "@lucide/svelte";
  import { apiFetch } from "@finanzas/client/api/client";
  import Label from "#lib/components/ui/Label.svelte";
  import Switch from "#lib/components/ui/Switch.svelte";
  import { useRefreshData } from "#lib/queries.ts";

  let { initial }: { initial: boolean } = $props();

  const refreshData = useRefreshData();
  // svelte-ignore state_referenced_locally
  let enabled = $state(initial);
  let pending = $state(false);

  async function onCheckedChange(value: boolean) {
    enabled = value;
    pending = true;
    await apiFetch("/api/admin/settings/registration", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ allow: value }),
    });
    pending = false;
    refreshData();
  }
</script>

<div class="flex items-center justify-between">
  <div class="space-y-0.5">
    <Label class="text-base">Permitir nuevos registros</Label>
    <p class="text-sm text-muted-foreground">
      {enabled ? "Cualquier visitante puede crear una cuenta" : "El registro está cerrado. Solo los admins pueden crear usuarios."}
    </p>
  </div>
  <div class="flex items-center gap-2">
    {#if pending}<Loader2 class="h-4 w-4 animate-spin" />{/if}
    <Switch checked={enabled} {onCheckedChange} aria-label="Permitir nuevos registros" />
  </div>
</div>

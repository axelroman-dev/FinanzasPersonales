<script lang="ts">
  import { Download, FileJson, Loader2, Upload } from "@lucide/svelte";
  import type { ExportData, ImportPreview, ImportResult, ImportStrategy } from "@finanzas/api/lib/export-import";
  import { apiFetch } from "@finanzas/client/api/client";
  import { cn } from "@finanzas/client/utils";
  import { readBackup } from "@finanzas/shared/backup-file";
  import Button from "#lib/components/ui/Button.svelte";
  import { buttonVariants } from "#lib/components/ui/button.ts";
  import { useRefreshData } from "#lib/queries.ts";

  /**
   * Export/import de los datos del usuario actual. Versión por usuario del
   * panel global (admin), sobre el mismo endpoint /api/import.
   */
  const refreshData = useRefreshData();
  let step = $state<"idle" | "preview" | "done">("idle");
  let preview = $state<ImportPreview | null>(null);
  let strategy = $state<ImportStrategy>("skip");
  let file = $state<File | null>(null);
  let error = $state<string | null>(null);
  let result = $state<ImportResult | null>(null);
  let pending = $state(false);

  async function handleExport() {
    error = null;
    const res = await apiFetch("/api/profile/export");
    if (!res.ok) {
      error = "Error al exportar";
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = res.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "finanzas.zip";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleFile(f: File) {
    error = null;
    result = null;
    try {
      // Del zip solo se leen los datos: los adjuntos viajan al importar
      const parsed = readBackup(new Uint8Array(await f.arrayBuffer()), { withFiles: false }).json as ExportData;
      if (!parsed.version || !parsed.data || parsed.scope !== "user") {
        error =
          "Archivo inválido. Debe ser un export de tus datos (el export global se importa desde Administración).";
        return;
      }
      const res = await apiFetch("/api/import?mode=preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ json: parsed }),
      });
      if (!res.ok) {
        error = "Error al analizar el archivo";
        return;
      }
      const data = (await res.json()) as ImportPreview;
      if (data.errors.length > 0) {
        error = data.errors.join(". ");
        return;
      }
      file = f;
      preview = data;
      step = "preview";
    } catch {
      error = "Archivo de respaldo inválido";
    }
  }

  async function handleApply() {
    if (!file) return;
    error = null;
    pending = true;
    const form = new FormData();
    form.append("file", file);
    form.append("strategy", strategy);
    const res = await apiFetch("/api/import?mode=apply", { method: "POST", body: form });
    pending = false;
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      error = data.error || "Error al importar";
      return;
    }
    result = await res.json();
    step = "done";
    refreshData();
  }

  function reset() {
    step = "idle";
    preview = null;
    file = null;
    result = null;
    error = null;
  }
</script>

{#snippet errorBox()}
  {#if error}
    <div class="rounded-md bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">{error}</div>
  {/if}
{/snippet}

{#if step === "preview" && preview}
  {@const duplicates =
    preview.duplicates.accounts.length + preview.duplicates.subscriptions.length + preview.duplicates.categories.length}
  {@const totals = [
    ["Cuentas", preview.totalAccounts],
    ["Movimientos", preview.totalTransactions],
    ["Suscripciones", preview.totalSubscriptions],
    ["Categorías", preview.totalCategories],
    ["Adjuntos", preview.totalAttachments],
  ] as const}
  <div class="space-y-4">
    <div class="rounded-md border bg-card p-4 space-y-3">
      <div class="flex items-center gap-2">
        <FileJson class="h-5 w-5 text-muted-foreground" />
        <p class="font-medium">Resumen</p>
      </div>
      <div class="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
        {#each totals as [label, value] (label)}
          <div>
            <p class="text-muted-foreground">{label}</p>
            <p class="font-semibold">{value}</p>
          </div>
        {/each}
      </div>
      {#if preview.attachmentsDisabled}
        <p class="text-xs text-warning">
          Los adjuntos no se importarán: este servidor no tiene configurada ATTACHMENTS_KEY.
        </p>
      {/if}
      {#if duplicates > 0}
        <p class="text-xs text-muted-foreground">{duplicates} elemento(s) ya existen en tu cuenta (mismo nombre).</p>
      {/if}
    </div>

    <div class="space-y-2">
      <p class="text-sm font-medium">Si algo ya existe</p>
      <select
        bind:value={strategy}
        class="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
      >
        <option value="skip">Saltar duplicados</option>
        <option value="overwrite">Sobrescribir existentes</option>
        <option value="create">Crear (duplicados fallarán)</option>
      </select>
    </div>

    {@render errorBox()}

    <!-- En móvil: apilados, la acción principal arriba -->
    <div class="flex flex-col-reverse gap-3 sm:flex-row [&>*]:w-full sm:[&>*]:w-auto">
      <Button variant="outline" onclick={reset} disabled={pending}>Cancelar</Button>
      <Button onclick={handleApply} disabled={pending}>
        {#if pending}<Loader2 class="h-4 w-4 animate-spin" />{:else}<Upload class="h-4 w-4" />{/if}
        Importar
      </Button>
    </div>
  </div>
{:else if step === "done" && result}
  <div class="space-y-4">
    <div class="rounded-md border border-success/20 bg-success/10 p-4">
      <p class="font-medium text-success">Importación completada</p>
      <ul class="text-sm text-success mt-1 space-y-0.5">
        <li>{result.created} creado(s)</li>
        <li>{result.updated} actualizado(s)</li>
        <li>{result.skipped} saltado(s)</li>
        {#if result.attachments > 0}<li>{result.attachments} adjunto(s)</li>{/if}
      </ul>
    </div>
    <Button variant="outline" onclick={reset}>Importar otro archivo</Button>
  </div>
{:else}
  <div class="space-y-4">
    <!-- Los dos botones llenan la tarjeta: apilados en móvil, a la par en escritorio -->
    <div class="flex flex-col gap-3 sm:flex-row">
      <Button variant="outline" onclick={handleExport} class="max-sm:w-full">
        <Download class="h-4 w-4" />
        Exportar mis datos
      </Button>
      <label class="block cursor-pointer max-sm:w-full">
        <span class={cn(buttonVariants({ variant: "outline" }), "max-sm:w-full")}>
          <Upload class="h-4 w-4" />
          Importar archivo
        </span>
        <input
          type="file"
          accept=".zip,.json,application/zip,application/json"
          class="hidden"
          onchange={(e) => {
            const input = e.currentTarget;
            const f = input.files?.[0];
            input.value = "";
            if (f) handleFile(f);
          }}
        />
      </label>
    </div>
    {@render errorBox()}
  </div>
{/if}

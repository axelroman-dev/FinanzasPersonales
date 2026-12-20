<script lang="ts">
  import { AlertTriangle, Download, FileJson, ShieldAlert, Upload } from "@lucide/svelte";
  import type {
    GlobalExportData,
    GlobalImportPreview,
    GlobalImportResult,
    ImportStrategy,
  } from "@finanzas/api/lib/export-import";
  import { apiFetch } from "@finanzas/client/api/client";
  import { cn } from "@finanzas/client/utils";
  import { readBackup } from "@finanzas/shared/backup-file";
  import Button from "#lib/components/ui/Button.svelte";
  import { buttonVariants } from "#lib/components/ui/button.ts";

  /** Export/import global de todo el sistema (solo admin), sobre /api/import con isGlobal */
  let step = $state<"idle" | "preview" | "done">("idle");
  let preview = $state<GlobalImportPreview | null>(null);
  let strategy = $state<ImportStrategy>("create");
  let file = $state<File | null>(null);
  let error = $state<string | null>(null);
  let result = $state<GlobalImportResult | null>(null);

  async function handleExport() {
    error = null;
    const res = await apiFetch("/api/admin/export");
    if (!res.ok) {
      error = "Error al exportar";
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = res.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "finanzas-global.zip";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleFile(f: File) {
    error = null;
    result = null;
    try {
      // Del zip solo se leen los datos: los adjuntos viajan al importar
      const parsed = readBackup(new Uint8Array(await f.arrayBuffer()), { withFiles: false }).json as GlobalExportData;
      if (!parsed.version || !parsed.users || parsed.scope !== "global") {
        error = "Archivo inválido. Debe ser un export global (scope: 'global').";
        return;
      }
      file = f;
      step = "preview";
      const res = await apiFetch("/api/import?mode=preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ json: parsed, isGlobal: true }),
      });
      if (!res.ok) {
        error = "Error al analizar el archivo";
        step = "idle";
        return;
      }
      preview = await res.json();
    } catch {
      error = "Archivo de respaldo inválido";
      step = "idle";
    }
  }

  async function handleApply() {
    if (!file || !preview) return;
    error = null;
    const form = new FormData();
    form.append("file", file);
    form.append("strategy", strategy);
    form.append("isGlobal", "true");
    const res = await apiFetch("/api/import?mode=apply", { method: "POST", body: form });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      error = data.error || "Error al importar";
      return;
    }
    result = await res.json();
    step = "done";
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
  {@const totals = [
    ["Cuentas", preview.totalAccounts],
    ["Movimientos", preview.totalTransactions],
    ["Suscripciones", preview.totalSubscriptions],
    ["Categorías", preview.totalCategories],
    ["Adjuntos", preview.totalAttachments],
  ] as const}
  <div class="space-y-4">
    <div class="rounded-md border border-warning/20 bg-warning/10 p-3 flex items-start gap-2">
      <ShieldAlert class="h-5 w-5 text-warning mt-0.5 shrink-0" />
      <div class="text-sm">
        <p class="font-medium text-warning">Importación global</p>
        <p class="text-warning mt-1">
          Este import contiene datos de {preview.users.length} usuario(s). Los datos de cada uno se importan a la cuenta
          con su mismo email; las que no existen se crean con una contraseña temporal.
        </p>
      </div>
    </div>

    <div class="rounded-md border bg-card divide-y text-sm">
      {#each preview.users as u (u.email)}
        <div class="flex items-center justify-between gap-2 p-3">
          <div class="min-w-0">
            <p class="font-medium truncate">{u.name}</p>
            <p class="text-xs text-muted-foreground truncate">{u.email}</p>
          </div>
          <div class="flex items-center gap-3 shrink-0 text-xs text-muted-foreground">
            <span>{u.totalAccounts} cuentas · {u.totalTransactions} movimientos</span>
            <span
              class={u.exists
                ? "rounded border px-1.5 py-0.5"
                : "rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-primary"}
            >
              {u.exists ? "Existente" : "Nuevo"}
            </span>
          </div>
        </div>
      {/each}
    </div>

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
    </div>

    <div class="space-y-2">
      <p class="text-sm font-medium">Estrategia</p>
      <select bind:value={strategy} class="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
        <option value="create">Crear (duplicados fallarán)</option>
        <option value="overwrite">Sobrescribir existentes</option>
        <option value="skip">Saltar duplicados</option>
      </select>
    </div>

    {@render errorBox()}

    <!-- En móvil: apilados, la acción principal arriba -->
    <div class="flex flex-col-reverse gap-3 sm:flex-row [&>*]:w-full sm:[&>*]:w-auto">
      <Button variant="outline" onclick={reset}>Cancelar</Button>
      <Button onclick={handleApply}><Upload class="h-4 w-4" />Importar todo</Button>
    </div>
  </div>
{:else if step === "done" && result}
  <div class="space-y-4">
    <div class="rounded-md border border-success/20 bg-success/10 p-4">
      <p class="font-medium text-success">Importación global completada</p>
      <ul class="text-sm text-success mt-1 space-y-0.5">
        <li>{result.created} creado(s)</li>
        <li>{result.updated} actualizado(s)</li>
        <li>{result.skipped} saltado(s)</li>
        {#if result.attachments > 0}<li>{result.attachments} adjunto(s)</li>{/if}
      </ul>
    </div>
    {#if result.createdUsers.length > 0}
      <div class="rounded-md border border-warning/20 bg-warning/10 p-4 space-y-2">
        <p class="font-medium text-warning">Usuarios creados con contraseña temporal</p>
        <p class="text-sm text-warning">
          Compártelas con cada usuario: tendrán que cambiarlas al iniciar sesión. No se volverán a mostrar.
        </p>
        <ul class="text-sm space-y-1">
          {#each result.createdUsers as u (u.email)}
            <li class="flex flex-wrap gap-x-2">
              <span>{u.email}</span>
              <code class="rounded bg-muted px-1.5">{u.tempPassword}</code>
            </li>
          {/each}
        </ul>
      </div>
    {/if}
    <Button variant="outline" onclick={reset}>Importar otro archivo</Button>
  </div>
{:else}
  <div class="space-y-4">
    <div class="flex flex-col gap-3 sm:flex-row">
      <Button variant="outline" onclick={handleExport} class="max-sm:w-full"><Download class="h-4 w-4" />Exportar todo (sistema)</Button>
      <label class="block cursor-pointer max-sm:w-full">
        <span class={cn(buttonVariants({ variant: "outline" }), "max-sm:w-full")}>
          <Upload class="h-4 w-4" />
          Importar archivo global
        </span>
        <input
          type="file"
          accept=".zip,.json,application/zip,application/json"
          class="hidden"
          onchange={(e) => {
            const f = e.currentTarget.files?.[0];
            if (f) handleFile(f);
          }}
        />
      </label>
    </div>

    {@render errorBox()}

    <div class="max-w-2xl space-y-1 rounded-md border p-3 text-xs text-muted-foreground">
      <p class="flex items-center gap-1 font-medium">
        <AlertTriangle class="h-3 w-3" />
        Importante
      </p>
      <p>
        El export global contiene datos de <strong>todos</strong> los usuarios (sin contraseñas; con los recibos adjuntos,
        descifrados). Al importarlo, los datos de cada usuario van a la cuenta con su mismo email; si no existe, se crea
        con una contraseña temporal.
      </p>
    </div>
  </div>
{/if}

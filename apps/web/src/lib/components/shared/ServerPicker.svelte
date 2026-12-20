<script lang="ts">
  import { Loader2, Server } from "@lucide/svelte";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { checkServer, parseServerUrl } from "@finanzas/client/native/server";
  import { changeServer } from "@finanzas/client/session";
  import Button from "#lib/components/ui/Button.svelte";
  import Input from "#lib/components/ui/Input.svelte";
  import Label from "#lib/components/ui/Label.svelte";
  import { refreshServer, server } from "#lib/native-server.svelte.ts";

  /**
   * Elegir el servidor en la app nativa, como el "servidor propio" de
   * Bitwarden: bajo el login muestra a cuál se conecta y deja cambiarlo. Antes
   * de guardar comprueba que ahí haya un servidor de la app que la acepte.
   */
  const queryClient = useQueryClient();
  let editing = $state(false);
  let value = $state("");
  let checking = $state(false);
  let error = $state<string | null>(null);
  const parsed = $derived(parseServerUrl(value));

  function startEditing() {
    value = server.url ?? "";
    error = null;
    editing = true;
  }

  async function onsubmit(e: SubmitEvent) {
    e.preventDefault();
    if (!parsed.ok) {
      error = parsed.error;
      return;
    }
    checking = true;
    error = null;
    try {
      const check = await checkServer(parsed.url);
      if (!check.ok) {
        error = check.error;
        return;
      }
      await changeServer(parsed.url);
      refreshServer();
      // Todo lo leído era del servidor anterior
      queryClient.clear();
      editing = false;
    } catch {
      error = "No se pudo cambiar de servidor. Inténtalo de nuevo.";
    } finally {
      checking = false;
    }
  }
</script>

{#if !editing && server.url}
  <!-- Discreto bajo el formulario: casi nunca se cambia -->
  <div class="mb-5 flex items-center gap-3 rounded-xl border px-3.5 py-3">
    <Server class="h-[18px] w-[18px] shrink-0 text-muted-foreground" />
    <div class="min-w-0 flex-1">
      <p class="text-xs text-subtle">Servidor</p>
      <p class="truncate text-[15px]" title={server.url}>{new URL(server.url).host}</p>
    </div>
    <button type="button" onclick={startEditing} class="shrink-0 text-sm font-medium text-primary hover:underline">
      Cambiar servidor
    </button>
  </div>
{:else}
  <form {onsubmit} class="mb-5 space-y-3 rounded-xl border p-3.5">
    <div class="space-y-2">
      <Label for="server-url">Servidor</Label>
      <Input
        id="server-url"
        bind:value
        placeholder="finanzas.midominio.com"
        inputmode="url"
        autocapitalize="none"
        autocorrect="off"
        spellcheck={false}
        autofocus
      />
      <p class="text-xs text-muted-foreground">La dirección de tu instalación de Finanzas Personales.</p>
    </div>
    {#if error}
      <div class="rounded-md border border-destructive/20 bg-destructive/10 p-2 text-xs text-destructive">{error}</div>
    {/if}
    {#if server.url && server.url !== (parsed.ok ? parsed.url : null)}
      <p class="text-xs text-muted-foreground">Al cambiar de servidor se cierra la sesión actual.</p>
    {/if}
    <div class="flex justify-end gap-2">
      {#if server.url}
        <Button type="button" variant="outline" size="sm" onclick={() => (editing = false)}>Cancelar</Button>
      {/if}
      <Button type="submit" size="sm" disabled={checking}>
        {#if checking}<Loader2 class="h-4 w-4 animate-spin" />{/if}
        {checking ? "Comprobando…" : "Guardar"}
      </Button>
    </div>
  </form>
{/if}

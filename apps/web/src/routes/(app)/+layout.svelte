<script lang="ts">
  import type { Snippet } from "svelte";
  import { goto } from "$app/navigation";
  import { Loader2 } from "@lucide/svelte";
  import { NetworkError } from "@finanzas/client/api/client";
  import { isNative } from "@finanzas/client/platform";
  import { SIDEBAR_COOKIE } from "@finanzas/client/utils";
  import { CHANGE_PASSWORD_PATH, WELCOME_PATH } from "@finanzas/shared/routes";
  import Sidebar from "#lib/components/shared/Sidebar.svelte";
  import TabBar from "#lib/components/shared/TabBar.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import { createAvailableUpdate, createMe } from "#lib/queries.ts";
  import { needsServer } from "#lib/native-server.svelte.ts";

  /**
   * Marco de la app (menú lateral y contenido). Lee el usuario de la API y
   * manda a la bienvenida o al cambio de contraseña si hace falta.
   */
  let { children }: { children: Snippet } = $props();

  const native = isNative();
  // App nativa sin servidor elegido: primero hay que elegirlo en el login
  const me = createMe(() => !needsServer());
  const update = createAvailableUpdate(() => me.data?.role === "ADMIN");

  const redirectTo = $derived(
    !me.data
      ? null
      : me.data.mustChangePassword
        ? CHANGE_PASSWORD_PATH
        : !me.data.onboarded
          ? WELCOME_PATH
          : null
  );

  $effect(() => {
    if (needsServer()) goto("/login/", { replace: true });
  });

  $effect(() => {
    // Las rutas llevan la barra final (trailingSlash: "always")
    if (redirectTo) goto(`${redirectTo}/`, { replace: true });
  });

  const defaultCollapsed = document.cookie.split("; ").includes(`${SIDEBAR_COOKIE}=1`);
</script>

{#if me.error}
  <div class="flex min-h-screen items-center justify-center p-4">
    <div class="max-w-sm space-y-4 text-center">
      <p class="text-sm text-destructive">{me.error.message}</p>
      {#if me.error instanceof NetworkError}
        <p class="text-xs text-muted-foreground">
          Revisa que el servidor esté encendido y que acepte este origen en CORS_ORIGINS.
        </p>
      {/if}
      <div class="flex justify-center gap-2">
        {#if native}
          <Button variant="outline" onclick={() => goto("/login/")}>Cambiar servidor</Button>
        {/if}
        <Button onclick={() => me.refetch()} disabled={me.isFetching}>
          {#if me.isFetching}<Loader2 class="h-4 w-4 animate-spin" />{/if}
          Reintentar
        </Button>
      </div>
    </div>
  </div>
{:else if needsServer() || !me.data || redirectTo}
  <div class="min-h-screen" aria-busy="true"></div>
{:else}
  <div class="flex min-h-screen">
    <Sidebar
      user={{ name: me.data.name, email: me.data.email, role: me.data.role }}
      update={update.data ?? null}
      {defaultCollapsed}
    />
    <!-- El espacio de abajo es el de la barra inferior (0 en escritorio) -->
    <main class="min-w-0 flex-1 pb-[var(--tab-bar)]">{@render children()}</main>
    <TabBar />
  </div>
{/if}

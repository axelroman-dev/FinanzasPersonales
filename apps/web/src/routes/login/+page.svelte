<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { hasSession, signInWithPassword } from "@finanzas/client/session";
  import { getRememberedEmail, updateRememberedEmail } from "@finanzas/client/remembered-email";
  import { isNative } from "@finanzas/client/platform";
  import AuthShell from "#lib/components/shared/AuthShell.svelte";
  import ServerPicker from "#lib/components/shared/ServerPicker.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import Checkbox from "#lib/components/ui/Checkbox.svelte";
  import Input from "#lib/components/ui/Input.svelte";
  import Label from "#lib/components/ui/Label.svelte";
  import PasswordInput from "#lib/components/ui/PasswordInput.svelte";
  import { createPublicConfig } from "#lib/queries.ts";
  import { needsServer } from "#lib/native-server.svelte.ts";

  const queryClient = useQueryClient();
  const native = isNative();
  // La app nativa no sabe a quién preguntar hasta elegir servidor
  const ready = $derived(!needsServer());
  const config = createPublicConfig(() => ready);

  const callbackUrl = page.url.searchParams.get("callbackUrl") ?? undefined;
  const remembered = getRememberedEmail();

  let email = $state(remembered ?? "");
  let password = $state("");
  let remember = $state(remembered !== null);
  let pending = $state(false);
  let formError = $state<string | null>(null);

  /** Solo rutas de la propia app: callbackUrl viene de la URL */
  function safeCallback(url: string | undefined): string {
    return url && url.startsWith("/") && !url.startsWith("//") ? url : "/";
  }

  // Con una sesión vigente no hay nada que hacer aquí (la app decide después
  // si toca cambiar la contraseña o la bienvenida)
  $effect(() => {
    if (!ready) return;
    let cancelled = false;
    hasSession().then((yes) => {
      if (yes && !cancelled) goto(safeCallback(callbackUrl), { replace: true });
    });
    return () => {
      cancelled = true;
    };
  });

  async function onsubmit(e: SubmitEvent) {
    e.preventDefault();
    pending = true;
    formError = null;
    const res = await signInWithPassword(email, password);
    if (!res.ok) {
      formError = res.error;
      pending = false;
      return;
    }
    updateRememberedEmail(email, remember);
    // Nada de lo guardado antes de entrar sirve (p. ej. /api/me en 401)
    queryClient.clear();
    await goto(safeCallback(callbackUrl));
  }
</script>

<AuthShell title="Inicia sesión" description="Tu balance real te espera.">
  {#if native}<ServerPicker />{/if}
  {#if page.url.searchParams.get("reset") === "1"}
    <div class="mb-5 rounded-lg border border-success/30 bg-success/10 p-3 text-sm text-success">
      Tu contraseña se actualizó. Inicia sesión con la nueva.
    </div>
  {/if}
  {#if ready}
  <form {onsubmit} class="space-y-4">
    <div class="space-y-2">
      <Label for="email">Correo</Label>
      <Input
        id="email"
        name="email"
        type="email"
        required
        autocomplete="email"
        placeholder="tu@correo.com"
        bind:value={email}
      />
    </div>
    <div class="space-y-2">
      <div class="flex items-baseline justify-between gap-2">
        <Label for="password">Contraseña</Label>
        {#if config.data?.canResetPassword}
          <a href="/forgot-password/" class="text-[13px] font-medium text-primary hover:underline">¿Olvidaste tu contraseña?</a>
        {/if}
      </div>
      <PasswordInput
        id="password"
        name="password"
        required
        autocomplete="current-password"
        placeholder="••••••••"
        autofocus={remembered !== null}
        bind:value={password}
      />
    </div>

    <div class="flex items-center gap-2">
      <Checkbox id="remember" name="remember" bind:checked={remember} />
      <Label for="remember" class="text-sm font-normal text-muted-foreground">Recordar mi correo</Label>
    </div>

    {#if formError}
      <div class="rounded-md border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
        {formError}
      </div>
    {/if}

    <Button type="submit" size="lg" disabled={pending} class="w-full">
      {pending ? "Entrando..." : "Entrar"}
    </Button>

    {#if config.data?.allowRegistration}
      <p class="text-center text-sm text-muted-foreground">
        ¿No tienes cuenta? <a href="/register/" class="font-medium text-primary hover:underline">Regístrate</a>
      </p>
    {/if}
  </form>
  {/if}
</AuthShell>

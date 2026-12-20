<script lang="ts">
  import { goto } from "$app/navigation";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { apiFetch } from "@finanzas/client/api/client";
  import { signInWithPassword } from "@finanzas/client/session";
  import AuthShell from "#lib/components/shared/AuthShell.svelte";
  import VerifyCode from "#lib/components/auth/VerifyCode.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import Input from "#lib/components/ui/Input.svelte";
  import Label from "#lib/components/ui/Label.svelte";
  import { createPublicConfig } from "#lib/queries.ts";

  /**
   * Registro en dos pasos cuando hay correo configurado: datos → código de 6
   * dígitos enviado al correo. La cuenta se crea al confirmar el código. Sin
   * correo, el servidor crea la cuenta en el primer paso.
   */
  type Fields = { name: string; email: string; password: string };

  const config = createPublicConfig();
  const queryClient = useQueryClient();
  let pending = $state(false);
  let formError = $state<string | null>(null);
  // Se conservan para volver al paso 1 y para iniciar sesión al final
  let fields = $state<Fields>({ name: "", email: "", password: "" });
  let step = $state<"form" | "code">("form");

  async function login(f: Fields) {
    await signInWithPassword(f.email, f.password);
    queryClient.clear();
    await goto("/");
  }

  async function onsubmit(e: SubmitEvent & { currentTarget: HTMLFormElement }) {
    e.preventDefault();
    formError = null;
    const data = new FormData(e.currentTarget);
    const next: Fields = {
      name: String(data.get("name") ?? ""),
      email: String(data.get("email") ?? "").trim(),
      password: String(data.get("password") ?? ""),
    };
    fields = next;
    if (next.password !== data.get("confirm")) {
      formError = "Las contraseñas no coinciden";
      return;
    }
    if (next.password.length < 8) {
      formError = "La contraseña debe tener al menos 8 caracteres";
      return;
    }
    pending = true;
    try {
      const res = await apiFetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        formError = body.error || "Error al crear la cuenta";
        return;
      }
      if (body.verify) {
        step = "code";
        return;
      }
      // Sin correo configurado la cuenta ya está creada
      await login(next);
    } catch {
      formError = "Error al crear la cuenta";
    } finally {
      pending = false;
    }
  }
</script>

{#if !config.data}
  <div class="min-h-screen" aria-busy="true"></div>
{:else if !config.data.allowRegistration}
  <AuthShell
    title="Registro deshabilitado"
    description="El administrador cerró el registro de usuarios nuevos. Si necesitas una cuenta, pídele que te invite."
  >
    <a href="/login/" class="text-sm font-medium text-primary hover:underline">Ir a iniciar sesión</a>
  </AuthShell>
{:else if step === "code"}
  <AuthShell eyebrow="Registro · paso 2 de 2" title="Revisa tu correo">
    {#snippet description()}
      Escribe el código de 6 dígitos que enviamos a <span class="font-medium text-foreground">{fields.email}</span>.
      Vence en 15 minutos.
    {/snippet}
    <VerifyCode email={fields.email} onVerified={() => login(fields)} />
    <button
      type="button"
      class="mt-5 text-sm text-muted-foreground hover:text-foreground"
      onclick={() => {
        formError = null;
        step = "form";
      }}>Cambiar mis datos</button
    >
  </AuthShell>
{:else}
  <AuthShell
    eyebrow={config.data.canResetPassword ? "Registro · paso 1 de 2" : "Registro"}
    title="Crea tu cuenta"
    description="Solo tus datos de acceso. Las monedas las eliges al entrar."
  >
    <form {onsubmit} class="space-y-4">
      <div class="space-y-2">
        <Label for="name">Nombre</Label>
        <Input id="name" name="name" required autocomplete="name" placeholder="Tu nombre" value={fields.name} />
      </div>
      <div class="space-y-2">
        <Label for="email">Correo</Label>
        <Input
          id="email"
          name="email"
          type="email"
          required
          autocomplete="email"
          placeholder="tu@correo.com"
          value={fields.email}
        />
      </div>
      <div class="space-y-2">
        <Label for="password">Contraseña</Label>
        <Input
          id="password"
          name="password"
          type="password"
          required
          autocomplete="new-password"
          placeholder="Mínimo 8 caracteres"
          value={fields.password}
        />
      </div>
      <div class="space-y-2">
        <Label for="confirm">Confirmar contraseña</Label>
        <Input
          id="confirm"
          name="confirm"
          type="password"
          required
          autocomplete="new-password"
          placeholder="••••••••"
          value={fields.password}
        />
      </div>

      {#if formError}
        <div class="rounded-md border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
          {formError}
        </div>
      {/if}

      <Button type="submit" size="lg" disabled={pending} class="w-full">
        {pending ? "Creando cuenta..." : "Crear cuenta"}
      </Button>

      <p class="text-center text-sm text-muted-foreground">
        ¿Ya tienes cuenta? <a href="/login/" class="font-medium text-primary hover:underline">Inicia sesión</a>
      </p>
    </form>
  </AuthShell>
{/if}

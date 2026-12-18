<script lang="ts">
  import { Wallet } from "@lucide/svelte";
  import { goto } from "$app/navigation";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { apiFetch } from "@finanzas/client/api/client";
  import { signInWithPassword } from "@finanzas/client/session";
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
  <div class="min-h-screen flex items-center justify-center bg-background p-4">
    <div class="w-full max-w-sm text-center">
      <div class="mx-auto h-12 w-12 rounded-lg bg-muted flex items-center justify-center mb-4">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          class="h-6 w-6 text-muted-foreground"
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      </div>
      <h1 class="text-2xl font-bold mb-2">Registro deshabilitado</h1>
      <p class="text-sm text-muted-foreground">
        El registro de nuevos usuarios está deshabilitado por el administrador. Si necesitas una cuenta, contacta al
        administrador.
      </p>
    </div>
  </div>
{:else}
  <div class="min-h-screen flex items-center justify-center bg-background p-4">
    <div class="w-full max-w-sm">
      <div class="mb-8 text-center">
        <div
          class="mx-auto h-12 w-12 rounded-lg bg-primary flex items-center justify-center text-primary-foreground mb-4"
        >
          <!-- El logo de la app, como en el login -->
          <Wallet class="h-6 w-6" />
        </div>
        <h1 class="text-2xl font-bold">Crear cuenta</h1>
        <p class="text-sm text-muted-foreground mt-1">Únete para gestionar tus finanzas</p>
      </div>

      {#if step === "code"}
        <VerifyCode
          email={fields.email}
          onBack={() => {
            formError = null;
            step = "form";
          }}
          onVerified={() => login(fields)}
        />
      {:else}
        <form {onsubmit} class="space-y-4">
          <div class="space-y-2">
            <Label for="name">Nombre</Label>
            <Input id="name" name="name" required autocomplete="name" placeholder="Tu nombre" value={fields.name} />
          </div>
          <div class="space-y-2">
            <Label for="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              required
              autocomplete="email"
              placeholder="tu@email.com"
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
            <div class="rounded-md bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">
              {formError}
            </div>
          {/if}

          <Button type="submit" disabled={pending} class="w-full">
            {pending ? "Creando cuenta..." : "Crear cuenta"}
          </Button>

          <p class="text-center text-sm text-muted-foreground">
            ¿Ya tienes cuenta? <a href="/login/" class="text-primary hover:underline">Inicia sesión</a>
          </p>
        </form>
      {/if}
    </div>
  </div>
{/if}

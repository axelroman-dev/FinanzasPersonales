<script lang="ts">
  import { MailCheck } from "@lucide/svelte";
  import { apiFetch } from "@finanzas/client/api/client";
  import AuthShell from "#lib/components/shared/AuthShell.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import Input from "#lib/components/ui/Input.svelte";
  import Label from "#lib/components/ui/Label.svelte";
  import { createPublicConfig } from "#lib/queries.ts";

  /** Pedir un enlace para crear una contraseña nueva (si hay correo configurado) */
  const config = createPublicConfig();
  let pending = $state(false);
  let error = $state<string | null>(null);
  let sentTo = $state<string | null>(null);

  async function onsubmit(e: SubmitEvent & { currentTarget: HTMLFormElement }) {
    e.preventDefault();
    pending = true;
    error = null;
    const email = String(new FormData(e.currentTarget).get("email") ?? "");
    try {
      const res = await apiFetch("/api/password/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        error = data.error || "No se pudo enviar. Intenta de nuevo.";
        return;
      }
      sentTo = email;
    } catch {
      error = "No se pudo enviar. Intenta de nuevo.";
    } finally {
      pending = false;
    }
  }
</script>

<AuthShell subtitle="Recupera tu contraseña">
  {#if !config.data}
    <!-- Sin datos aún -->
  {:else if !config.data.canResetPassword}
    <div class="space-y-4 text-center">
      <p class="text-sm text-muted-foreground">
        La recuperación por correo no está disponible. Pide a un administrador que te ayude a restablecer tu contraseña.
      </p>
      <a href="/login/" class="text-sm text-primary hover:underline">Volver a iniciar sesión</a>
    </div>
  {:else if sentTo}
    <!-- El mismo mensaje exista o no la cuenta: no se revela quién está registrado -->
    <div class="space-y-4 text-center">
      <MailCheck class="mx-auto h-10 w-10 text-primary" />
      <p class="text-sm">
        Si <span class="font-medium">{sentTo}</span> tiene una cuenta, te enviamos un enlace para crear una contraseña
        nueva. Vence en 1 hora.
      </p>
      <p class="text-xs text-muted-foreground">¿No llega? Revisa tu carpeta de spam.</p>
      <a href="/login/" class="text-sm text-primary hover:underline">Volver a iniciar sesión</a>
    </div>
  {:else}
    <form {onsubmit} class="space-y-4">
      <p class="text-sm text-muted-foreground">
        Escribe el correo de tu cuenta y te enviaremos un enlace para crear una contraseña nueva.
      </p>
      <div class="space-y-2">
        <Label for="email">Email</Label>
        <Input id="email" name="email" type="email" required autocomplete="email" placeholder="tu@email.com" />
      </div>
      {#if error}
        <div class="rounded-md bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">{error}</div>
      {/if}
      <Button type="submit" disabled={pending} class="w-full">{pending ? "Enviando..." : "Enviar enlace"}</Button>
      <p class="text-center text-sm">
        <a href="/login/" class="text-primary hover:underline">Volver a iniciar sesión</a>
      </p>
    </form>
  {/if}
</AuthShell>

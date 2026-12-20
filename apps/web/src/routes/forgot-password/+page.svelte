<script lang="ts">
  import { ArrowLeft, Check } from "@lucide/svelte";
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

{#snippet back()}
  <a href="/login/" class="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
    <ArrowLeft class="h-4 w-4" />Volver a iniciar sesión
  </a>
{/snippet}

<AuthShell eyebrow="Recuperar acceso" title="Recupera tu contraseña" description={config.data?.canResetPassword && !sentTo ? "Te enviaremos un enlace para crear una nueva." : undefined}>
  {#if !config.data}
    <!-- Sin datos aún -->
  {:else if !config.data.canResetPassword}
    <p class="text-[15px] text-muted-foreground">
      La recuperación por correo no está disponible. Pide a un administrador que te ayude a restablecer tu contraseña.
    </p>
    {@render back()}
  {:else if sentTo}
    <!-- El mismo mensaje exista o no la cuenta: no se revela quién está registrado -->
    <div class="flex gap-2.5 rounded-lg border p-3.5 text-sm">
      <Check class="mt-0.5 h-4 w-4 shrink-0 text-success" />
      <p>
        Si <span class="font-medium">{sentTo}</span> tiene una cuenta, te enviamos un enlace para crear una contraseña
        nueva. Vence en 1 hora; si no llega, revisa spam.
      </p>
    </div>
    {@render back()}
  {:else}
    <form {onsubmit} class="space-y-4">
      <div class="space-y-2">
        <Label for="email">Correo</Label>
        <Input id="email" name="email" type="email" required autocomplete="email" placeholder="tu@correo.com" />
      </div>
      {#if error}
        <div class="rounded-md border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
      {/if}
      <Button type="submit" size="lg" disabled={pending} class="w-full">{pending ? "Enviando..." : "Enviar enlace"}</Button>
    </form>
    {@render back()}
  {/if}
</AuthShell>

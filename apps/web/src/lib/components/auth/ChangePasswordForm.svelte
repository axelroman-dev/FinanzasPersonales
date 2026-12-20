<script lang="ts">
  import { Loader2 } from "@lucide/svelte";
  import { apiFetch } from "@finanzas/client/api/client";
  import { signInWithPassword } from "@finanzas/client/session";
  import Button from "#lib/components/ui/Button.svelte";
  import Input from "#lib/components/ui/Input.svelte";
  import Label from "#lib/components/ui/Label.svelte";

  /** Cambio de contraseña: desde el perfil o, obligatorio, tras una contraseña temporal */
  let {
    isMandatory = false,
    userName,
    userEmail,
  }: { isMandatory?: boolean; userName?: string; userEmail?: string } = $props();

  let pending = $state(false);
  let error = $state<string | null>(null);
  let currentPassword = $state("");
  let newPassword = $state("");
  let confirmPassword = $state("");

  /**
   * Al inicio con una carga completa: la sesión cambió y el caché de las
   * consultas (/api/me con mustChangePassword) tiene datos viejos
   */
  function goHomeFresh() {
    window.location.assign("/");
  }

  async function onsubmit(e: SubmitEvent) {
    e.preventDefault();
    error = null;
    if (newPassword !== confirmPassword) {
      error = "Las contraseñas no coinciden";
      return;
    }
    if (newPassword.length < 8) {
      error = "La nueva contraseña debe tener al menos 8 caracteres";
      return;
    }
    pending = true;
    try {
      const res = await apiFetch("/api/profile/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (!res.ok) {
        const data = await res.json();
        error = data.error || "Error al cambiar contraseña";
        return;
      }
      // El token actual todavía trae mustChangePassword: se re-autentica con la nueva
      if (!userEmail) {
        goHomeFresh();
        return;
      }
      const result = await signInWithPassword(userEmail, newPassword);
      if (!result.ok) {
        error = "Contraseña cambiada pero no se pudo refrescar la sesión. Cierra sesión manualmente.";
        return;
      }
      goHomeFresh();
    } finally {
      pending = false;
    }
  }
</script>

<form {onsubmit} class="space-y-4">
  {#if !isMandatory && userName}
    <div class="text-sm text-muted-foreground">
      Cambiar contraseña para <strong class="text-foreground">{userName}</strong>
    </div>
  {/if}

  <div class="space-y-2">
    <Label for="currentPassword">Contraseña actual</Label>
    <Input
      id="currentPassword"
      type="password"
      bind:value={currentPassword}
      required
      autocomplete="current-password"
      autofocus={isMandatory}
    />
  </div>

  <div class="space-y-2">
    <Label for="newPassword">Nueva contraseña</Label>
    <Input
      id="newPassword"
      type="password"
      bind:value={newPassword}
      required
      minlength={8}
      autocomplete="new-password"
      placeholder="Mínimo 8 caracteres"
    />
  </div>

  <div class="space-y-2">
    <Label for="confirmPassword">Confirmar nueva contraseña</Label>
    <Input
      id="confirmPassword"
      type="password"
      bind:value={confirmPassword}
      required
      minlength={8}
      autocomplete="new-password"
    />
  </div>

  {#if error}
    <div class="rounded-md bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">{error}</div>
  {/if}

  <Button type="submit" size={isMandatory ? "lg" : "default"} disabled={pending} class="w-full {isMandatory ? '' : 'sm:w-auto'}">
    {#if pending}<Loader2 class="h-4 w-4 animate-spin" />{/if}
    {isMandatory ? "Guardar y continuar" : "Cambiar contraseña"}
  </Button>
</form>

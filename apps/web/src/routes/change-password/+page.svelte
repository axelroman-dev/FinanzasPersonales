<script lang="ts">
  import { goto } from "$app/navigation";
  import AuthShell from "#lib/components/shared/AuthShell.svelte";
  import ChangePasswordForm from "#lib/components/auth/ChangePasswordForm.svelte";
  import { createMe } from "#lib/queries.ts";

  /** Cambio obligatorio tras una contraseña temporal; si no hace falta, al inicio */
  const me = createMe();
  const notNeeded = $derived(me.data?.mustChangePassword === false);

  $effect(() => {
    if (notNeeded) goto("/", { replace: true });
  });
</script>

{#if !me.data || notNeeded}
  <div class="min-h-screen" aria-busy="true"></div>
{:else}
  <AuthShell
    eyebrow="◷ Cambio obligatorio"
    eyebrowClass="text-warning"
    title="Crea tu contraseña"
    description="Entraste con una contraseña temporal. Cámbiala para continuar."
  >
    <ChangePasswordForm isMandatory userName={me.data.name} userEmail={me.data.email} />
    <p class="mt-5 text-[13px] text-subtle">Sesión iniciada como <span class="text-muted-foreground">{me.data.email}</span></p>
  </AuthShell>
{/if}

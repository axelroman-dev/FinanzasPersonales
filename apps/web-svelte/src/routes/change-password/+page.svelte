<script lang="ts">
  import { goto } from "$app/navigation";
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
  <div class="min-h-screen flex items-center justify-center bg-background p-4">
    <div class="w-full max-w-md">
      <div class="mb-6 text-center">
        <div class="mx-auto h-12 w-12 rounded-lg bg-amber-500/20 flex items-center justify-center mb-4">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            class="h-6 w-6 text-amber-500"
          >
            <path d="M12 9v2a2 2 0 0 1-2 2H6" />
            <path d="M12 9V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v4" />
            <rect x="2" y="9" width="20" height="11" rx="2" />
          </svg>
        </div>
        <h1 class="text-2xl font-bold">Cambia tu contraseña</h1>
        <p class="text-sm text-muted-foreground mt-2">
          Tu cuenta tiene una contraseña temporal. Por seguridad, debes cambiarla antes de continuar.
        </p>
      </div>

      <ChangePasswordForm isMandatory userName={me.data.name} userEmail={me.data.email} />

      <p class="text-xs text-muted-foreground text-center mt-4">
        Sesión iniciada como <strong>{me.data.email}</strong>
      </p>
    </div>
  </div>
{/if}

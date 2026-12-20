<script lang="ts">
  import { goto } from "$app/navigation";
  import CurrencySettingsForm from "#lib/components/profile/CurrencySettingsForm.svelte";
  import AuthShell from "#lib/components/shared/AuthShell.svelte";
  import { createCurrencySettings, createMe } from "#lib/queries.ts";

  /**
   * Configuración inicial de una cuenta nueva: moneda principal, secundarias y
   * proveedor del tipo de cambio. Hasta guardarla, (app)/+layout.svelte manda aquí.
   */
  const me = createMe();
  const currencyForm = createCurrencySettings();
  const done = $derived(me.data?.onboarded === true);

  $effect(() => {
    if (done) goto("/", { replace: true });
  });
</script>

{#if !me.data || !currencyForm.data || done}
  <div class="min-h-screen" aria-busy="true"></div>
{:else}
  <AuthShell
    eyebrow="Bienvenida"
    title={`Hola, ${me.data.name.split(" ")[0]}. Elige tus monedas`}
    description="Y de dónde sale el tipo de cambio. Puedes cambiarlo después en Mi perfil."
  >
    <CurrencySettingsForm {...currencyForm.data} mode="welcome" />
    <p class="mt-5 text-[13px] text-subtle">Sesión iniciada como <span class="text-muted-foreground">{me.data.email}</span></p>
  </AuthShell>
{/if}

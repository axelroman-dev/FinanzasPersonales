<script lang="ts">
  import { Coins } from "@lucide/svelte";
  import { goto } from "$app/navigation";
  import CurrencySettingsForm from "#lib/components/profile/CurrencySettingsForm.svelte";
  import Card from "#lib/components/ui/Card.svelte";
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
  <div class="min-h-screen flex items-center justify-center bg-background p-4">
    <div class="w-full max-w-md">
      <div class="mb-6 text-center">
        <div
          class="mx-auto h-12 w-12 rounded-lg bg-primary flex items-center justify-center text-primary-foreground mb-4"
        >
          <Coins class="h-6 w-6" />
        </div>
        <h1 class="text-2xl font-bold">Te damos la bienvenida, {me.data.name.split(" ")[0]}</h1>
        <p class="text-sm text-muted-foreground mt-2">
          Antes de empezar, elige tus monedas y de dónde sale el tipo de cambio. Puedes cambiarlo después en Mi perfil.
        </p>
      </div>

      <Card>
        <div class="p-6">
          <CurrencySettingsForm {...currencyForm.data} mode="welcome" />
        </div>
      </Card>

      <p class="text-xs text-muted-foreground text-center mt-4">
        Sesión iniciada como <strong>{me.data.email}</strong>
      </p>
    </div>
  </div>
{/if}

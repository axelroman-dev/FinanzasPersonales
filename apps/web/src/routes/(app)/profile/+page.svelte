<script lang="ts">
  import ChangePasswordForm from "#lib/components/auth/ChangePasswordForm.svelte";
  import CurrencySettingsForm from "#lib/components/profile/CurrencySettingsForm.svelte";
  import DangerZone from "#lib/components/profile/DangerZone.svelte";
  import ThemeSelector from "#lib/components/profile/ThemeSelector.svelte";
  import ProfileForm from "#lib/components/profile/ProfileForm.svelte";
  import UserImportExportPanel from "#lib/components/profile/UserImportExportPanel.svelte";
  import PageError from "#lib/components/shared/PageError.svelte";
  import PageSkeleton from "#lib/components/shared/PageSkeleton.svelte";
  import Card from "#lib/components/ui/Card.svelte";
  import { themeLocked } from "#lib/theme.svelte.ts";
  import { createCurrencySettings, createMe } from "#lib/queries.ts";

  /** Mi perfil: lee de la API (ver /api/me y /api/profile/currencies) */
  const me = createMe();
  const currencyForm = createCurrencySettings();
  const error = $derived(me.error ?? currencyForm.error);
</script>

{#snippet header(title: string, description: string, titleClass = "")}
  <div class="flex flex-col space-y-1.5 p-6">
    <div class="text-lg font-semibold leading-none tracking-tight {titleClass}">{title}</div>
    <div class="text-sm text-muted-foreground">{description}</div>
  </div>
{/snippet}

{#if error}
  <PageError what="tu perfil" {error} width="max-w-3xl" />
{:else if !me.data || !currencyForm.data}
  <PageSkeleton width="max-w-3xl" />
{:else}
  {@const isSystem = me.data.isSystem}
  <div class="p-4 sm:p-6 md:p-8 max-w-3xl mx-auto space-y-6">
    <div>
      <h1 class="page-title">Mi perfil</h1>
      <p class="text-muted-foreground">Administra tu información personal, contraseña y datos</p>
    </div>

    <Card>
      {@render header("Información personal", "Actualiza tu nombre. El email no se puede cambiar desde aquí.")}
      <div class="p-6 pt-0">
        <ProfileForm initialName={me.data.name} initialEmail={me.data.email} role={me.data.role} {isSystem} />
      </div>
    </Card>

    {#if !themeLocked}
      <Card>
        {@render header("Apariencia", "Se guarda en este dispositivo.")}
        <div class="p-6 pt-0"><ThemeSelector /></div>
      </Card>
    {/if}

    <Card>
      {@render header(
        "Monedas",
        "Tu moneda principal, las demás monedas en las que tienes cuentas y de dónde sale el tipo de cambio"
      )}
      <div class="p-6 pt-0">
        <CurrencySettingsForm {...currencyForm.data} />
      </div>
    </Card>

    <Card>
      {@render header(
        "Cambiar contraseña",
        isSystem
          ? "La contraseña del administrador del sistema se configura en el servidor"
          : "Necesitarás tu contraseña actual para confirmar el cambio"
      )}
      <div class="p-6 pt-0">
        {#if isSystem}
          <p class="text-sm text-muted-foreground">
            Cambia <code>ADMIN_PASSWORD</code> en el <code>.env</code> y reinicia el servidor.
          </p>
        {:else}
          <ChangePasswordForm userName={me.data.name} userEmail={me.data.email} />
        {/if}
      </div>
    </Card>

    <Card>
      {@render header(
        "Mis datos",
        "Descarga una copia (.zip) de tus cuentas, movimientos, suscripciones, categorías y recibos adjuntos, o restáurala desde un archivo exportado antes."
      )}
      <div class="p-6 pt-0">
        <UserImportExportPanel />
      </div>
    </Card>

    <Card class="border-destructive/40">
      {@render header("Zona de peligro", "Acciones irreversibles. Se confirman con tu contraseña.", "text-destructive")}
      <div class="p-6 pt-0">
        <DangerZone canDelete={!isSystem} />
      </div>
    </Card>
  </div>
{/if}

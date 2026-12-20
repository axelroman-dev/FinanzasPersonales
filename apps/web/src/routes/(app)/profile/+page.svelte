<script lang="ts">
  import type { Snippet } from "svelte";
  import { ChevronLeft, ChevronRight, LogOut } from "@lucide/svelte";
  import { RATE_PROVIDERS } from "@finanzas/shared/rate-providers";
  import ChangePasswordForm from "#lib/components/auth/ChangePasswordForm.svelte";
  import CurrencySettingsForm from "#lib/components/profile/CurrencySettingsForm.svelte";
  import DangerZone from "#lib/components/profile/DangerZone.svelte";
  import ProfileForm from "#lib/components/profile/ProfileForm.svelte";
  import ProfileSheet from "#lib/components/profile/ProfileSheet.svelte";
  import ThemeSelector from "#lib/components/profile/ThemeSelector.svelte";
  import UserImportExportPanel from "#lib/components/profile/UserImportExportPanel.svelte";
  import PageError from "#lib/components/shared/PageError.svelte";
  import PageSkeleton from "#lib/components/shared/PageSkeleton.svelte";
  import SignOutDialog from "#lib/components/shared/SignOutDialog.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import { wide } from "#lib/media.svelte.ts";
  import { createCurrencySettings, createMe } from "#lib/queries.ts";
  import { themeLocked } from "#lib/theme.svelte.ts";

  /**
   * Mi perfil: en escritorio, cada sección con sus ajustes a la vista; en el
   * celular, filas que abren cada ajuste en una hoja
   */
  const me = createMe();
  const currencyForm = createCurrencySettings();
  const error = $derived(me.error ?? currencyForm.error);

  let sheet = $state<"datos" | "monedas" | "datos-export" | null>(null);
  let passwordOpen = $state(false);
  let signOutOpen = $state(false);
  const sheetOpen = (name: typeof sheet) => ({
    get value() {
      return sheet === name;
    },
    set value(open: boolean) {
      sheet = open ? name : null;
    },
  });
  const datosSheet = sheetOpen("datos");
  const monedasSheet = sheetOpen("monedas");
  const exportSheet = sheetOpen("datos-export");
</script>

{#snippet section(title: string, description: string, content: Snippet, danger = false)}
  <section class="grid gap-x-10 gap-y-4 border-b py-8 first:pt-0 last:border-b-0 lg:grid-cols-[240px_minmax(0,1fr)]">
    <div>
      <h2 class="text-[15px] font-semibold {danger ? 'text-destructive' : ''}">{title}</h2>
      <p class="mt-1 text-[13px] text-subtle">{description}</p>
    </div>
    <div class="min-w-0">{@render content()}</div>
  </section>
{/snippet}

{#snippet group(title: string, content: Snippet, danger = false)}
  <section class="space-y-2">
    <h2 class="text-xs font-semibold uppercase tracking-[0.08em] {danger ? 'text-destructive' : 'text-subtle'}">{title}</h2>
    <div class="divide-y overflow-hidden rounded-xl border">{@render content()}</div>
  </section>
{/snippet}

{#snippet row(label: string, value: string, onclick?: () => void)}
  {#if onclick}
    <button
      type="button"
      {onclick}
      class="flex min-h-[54px] w-full items-center gap-3 px-4 text-left text-[15px] hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      <span class="shrink-0 text-muted-foreground">{label}</span>
      <span class="min-w-0 flex-1 truncate text-right">{value}</span>
      <ChevronRight class="h-4 w-4 shrink-0 text-subtle" aria-hidden="true" />
    </button>
  {:else}
    <div class="flex min-h-[54px] items-center gap-3 px-4 text-[15px]">
      <span class="shrink-0 text-muted-foreground">{label}</span>
      <span class="min-w-0 flex-1 truncate text-right text-muted-foreground">{value}</span>
    </div>
  {/if}
{/snippet}

{#if error}
  <PageError what="tu perfil" {error} />
{:else if !me.data || !currencyForm.data}
  <PageSkeleton />
{:else}
  {@const user = me.data}
  {@const isSystem = user.isSystem}
  {@const currencies = currencyForm.data}
  <div class="mx-auto max-w-[1136px] space-y-7 px-5 pb-28 pt-6 lg:space-y-10 lg:px-12 lg:pb-14 lg:pt-10">
    <header class="flex items-center gap-1">
      <a
        href="/more/"
        aria-label="Volver a Más"
        class="-ml-2.5 flex h-11 w-9 shrink-0 items-center justify-center text-muted-foreground lg:hidden"
      >
        <ChevronLeft class="h-5 w-5" />
      </a>
      <h1 class="page-title">Mi perfil</h1>
    </header>

    {#snippet profileForm()}
      <ProfileForm initialName={user.name} initialEmail={user.email} role={user.role} {isSystem} />
    {/snippet}
    {#snippet currencyFields()}<CurrencySettingsForm {...currencies} />{/snippet}
    {#snippet theme()}<ThemeSelector />{/snippet}
    {#snippet password()}
      {#if isSystem}
        <p class="text-[15px] text-muted-foreground">
          La del administrador del sistema se cambia en el servidor: <code>ADMIN_PASSWORD</code> en el <code>.env</code>,
          y reinicia.
        </p>
      {:else}
        <Button variant="outline" onclick={() => (passwordOpen = true)}>Cambiar contraseña</Button>
      {/if}
    {/snippet}
    {#snippet signOut()}
      <Button
        variant="outline"
        class="h-12 w-full text-base lg:h-[var(--control)] lg:w-auto lg:text-sm"
        onclick={() => (signOutOpen = true)}
      >
        <LogOut class="h-4 w-4" strokeWidth={1.8} />
        Cerrar sesión
      </Button>
    {/snippet}
    {#snippet backup()}<UserImportExportPanel />{/snippet}
    {#snippet danger()}<DangerZone canDelete={!isSystem} />{/snippet}

    {#if wide.value}
      <div>
        {@render section("Datos", "Así te saludamos en el Dashboard.", profileForm)}
        {#if !themeLocked}{@render section("Apariencia", "Se guarda en este dispositivo.", theme)}{/if}
        {@render section(
          "Monedas",
          "Tu moneda principal, las demás en que tienes cuentas y de dónde sale el tipo de cambio.",
          currencyFields
        )}
        {@render section("Seguridad", "Necesitarás tu contraseña actual.", password)}
        {@render section(
          "Mis datos",
          "Una copia (.zip) de tus cuentas, movimientos, suscripciones, categorías y recibos, para guardarla o restaurarla.",
          backup
        )}
        {@render section("Sesión", "Sal de tu cuenta en este dispositivo.", signOut)}
        {@render section("Zona de peligro", "No se puede deshacer. Se confirma con tu contraseña.", danger, true)}
      </div>
    {:else}
      {#snippet datosRows()}
        {@render row("Nombre", user.name, isSystem ? undefined : () => (sheet = "datos"))}
        {@render row("Correo", user.email)}
      {/snippet}
      {#snippet monedasRows()}
        {@render row("Principal", currencies.initialPrimary, () => (sheet = "monedas"))}
        {@render row("Secundarias", currencies.initialSecondary.join(", ") || "Ninguna", () => (sheet = "monedas"))}
        {@render row("Tipo de cambio", RATE_PROVIDERS[currencies.initialProvider].label, () => (sheet = "monedas"))}
      {/snippet}
      {#snippet cuentaRows()}
        {#if !isSystem}{@render row("Cambiar contraseña", "", () => (passwordOpen = true))}{/if}
        {@render row("Exportar o importar mis datos", "", () => (sheet = "datos-export"))}
      {/snippet}
      {@render group("Datos", datosRows)}
      {#if !themeLocked}
        <section class="space-y-2">
          <h2 class="text-xs font-semibold uppercase tracking-[0.08em] text-subtle">Apariencia</h2>
          <ThemeSelector />
        </section>
      {/if}
      {@render group("Monedas", monedasRows)}
      {@render group("Cuenta", cuentaRows)}
      <section class="space-y-2">
        <h2 class="text-xs font-semibold uppercase tracking-[0.08em] text-subtle">Sesión</h2>
        {@render signOut()}
      </section>
      <section class="space-y-2">
        <h2 class="text-xs font-semibold uppercase tracking-[0.08em] text-destructive">Zona de peligro</h2>
        <DangerZone canDelete={!isSystem} />
      </section>

      <ProfileSheet title="Datos" bind:open={datosSheet.value}>{@render profileForm()}</ProfileSheet>
      <ProfileSheet title="Monedas" bind:open={monedasSheet.value}>{@render currencyFields()}</ProfileSheet>
      <ProfileSheet title="Mis datos" bind:open={exportSheet.value}>{@render backup()}</ProfileSheet>
    {/if}
  </div>

  <SignOutDialog bind:open={signOutOpen} />
  {#if !isSystem}
    <ProfileSheet title="Cambiar contraseña" bind:open={passwordOpen}>
      <ChangePasswordForm userEmail={user.email} />
    </ProfileSheet>
  {/if}
{/if}

<script lang="ts">
  import { ChevronLeft, CircleCheck, CircleSlash, Clock, Plus } from "@lucide/svelte";
  import type { AdminUserDTO } from "@finanzas/api/lib/queries/admin";
  import { formatShortDate } from "@finanzas/client/utils";
  import { formatBytes, lastAccessLabel } from "#lib/components/admin/admin.ts";
  import CreateUserDialog from "#lib/components/admin/CreateUserDialog.svelte";
  import GlobalImportExportPanel from "#lib/components/admin/GlobalImportExportPanel.svelte";
  import MailTest from "#lib/components/admin/MailTest.svelte";
  import RegistrationToggle from "#lib/components/admin/RegistrationToggle.svelte";
  import UserActions from "#lib/components/admin/UserActions.svelte";
  import PageError from "#lib/components/shared/PageError.svelte";
  import PageSkeleton from "#lib/components/shared/PageSkeleton.svelte";
  import { initials } from "#lib/components/shared/sidebar.ts";
  import Button from "#lib/components/ui/Button.svelte";
  import { createAdminSettings, createAdminStats, createAdminUsers } from "#lib/queries.ts";

  /** Panel admin: conteos, usuarios y ajustes del sistema en una sola página */
  const stats = createAdminStats();
  const users = createAdminUsers();
  const settings = createAdminSettings();
  const error = $derived(stats.error ?? users.error ?? settings.error);
  const now = new Date();
  const count = new Intl.NumberFormat("es-MX");

  function actionsData(u: AdminUserDTO, canEmail: boolean) {
    return {
      id: u.id,
      email: u.email,
      invitePending: u.invitePending,
      canEmail,
      role: u.role,
      isActive: u.isActive,
      isSelf: u.isSelf,
      isSystem: u.isSystem,
    };
  }

  const heading = "text-xs font-semibold uppercase tracking-[0.08em] text-subtle";
</script>

<!-- Estado: invitación pendiente, desactivado o activo -->
{#snippet status(u: AdminUserDTO)}
  {#if u.invitePending}
    <span class="inline-flex items-center gap-1 text-warning"><Clock class="h-3.5 w-3.5" />Invitación enviada</span>
  {:else if !u.isActive}
    <span class="inline-flex items-center gap-1 text-subtle"><CircleSlash class="h-3.5 w-3.5" />Desactivado</span>
  {:else}
    <span class="inline-flex items-center gap-1 text-success"><CircleCheck class="h-3.5 w-3.5" />Activo</span>
  {/if}
{/snippet}

<!-- Marcas junto al nombre -->
{#snippet flags(u: AdminUserDTO)}
  {#if u.isSelf}<span class="text-[13px] font-normal text-subtle">(tú)</span>{/if}
  {#if u.isSystem}
    <span class="rounded-full border px-1.5 text-[11px] font-medium text-muted-foreground" title="Cuenta fija; la contraseña se configura en el .env">Sistema</span>
  {/if}
  {#if u.mustChangePassword}
    <span class="rounded-full border px-1.5 text-[11px] font-medium text-muted-foreground" title="Debe cambiarla al iniciar sesión por primera vez">Contraseña temporal</span>
  {/if}
{/snippet}

{#if error}
  <PageError what="el panel admin" {error} />
{:else if !stats.data || !users.data || !settings.data}
  <PageSkeleton />
{:else}
  {@const s = stats.data}
  {@const { users: list, canEmail } = users.data}
  {@const { allowRegistration, updated, mail, mailTestDefaultTo } = settings.data}
  <div class="mx-auto max-w-[1136px] space-y-8 px-5 pb-28 pt-6 lg:space-y-10 lg:px-12 lg:pb-14 lg:pt-10">
    <header class="flex items-center gap-1">
      <a
        href="/more/"
        aria-label="Volver a Más"
        class="-ml-2.5 flex h-11 w-9 shrink-0 items-center justify-center text-muted-foreground lg:hidden"
      >
        <ChevronLeft class="h-5 w-5" />
      </a>
      <h1 class="page-title">Panel admin</h1>
    </header>

    <dl
      class="grid grid-cols-2 overflow-hidden rounded-xl border max-lg:divide-x max-lg:[&>div:nth-child(n+3)]:border-t lg:grid-cols-4 lg:rounded-none lg:border-x-0 lg:border-t-0 lg:pb-8"
    >
      {#snippet stat(label: string, value: string, note = "")}
        <div class="min-w-0 p-4 lg:p-0">
          <dt class="text-[13px] text-muted-foreground lg:text-xs lg:font-semibold lg:uppercase lg:tracking-[0.08em] lg:text-subtle">{label}</dt>
          <dd class="mt-1 text-xl font-semibold tabular-nums lg:mt-2 lg:text-[28px] lg:leading-none">{value}</dd>
          {#if note}<dd class="mt-1 text-[13px] text-subtle max-lg:hidden lg:mt-2">{note}</dd>{/if}
        </div>
      {/snippet}
      {@render stat(
        "Usuarios",
        count.format(s.users),
        `${count.format(s.activeUsers)} activos${s.invitedUsers ? ` · ${s.invitedUsers} invitado${s.invitedUsers === 1 ? "" : "s"}` : ""}`
      )}
      {@render stat("Cuentas", count.format(s.accounts))}
      {@render stat("Movimientos", count.format(s.transactions))}
      {@render stat(
        "Recibos",
        formatBytes(s.attachments.bytes),
        `${count.format(s.attachments.count)} archivo${s.attachments.count === 1 ? "" : "s"}`
      )}
    </dl>

    <section class="space-y-3 lg:space-y-4">
      <div class="flex items-center justify-between gap-3">
        <h2 class="{heading} lg:text-lg lg:font-semibold lg:normal-case lg:tracking-normal lg:text-foreground">Usuarios</h2>
        <CreateUserDialog canInvite={canEmail}>
          {#snippet trigger(props)}
            <Button {...props} size="sm" variant="outline"><Plus class="h-4 w-4" />Nuevo usuario</Button>
          {/snippet}
        </CreateUserDialog>
      </div>

      <div role="table" aria-label="Usuarios" class="grid grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(0,1fr)_110px_170px_130px_auto]">
        <div role="row" class="col-span-full hidden grid-cols-subgrid border-b pb-3 lg:grid {heading}">
          <span role="columnheader">Usuario</span><span role="columnheader">Rol</span><span role="columnheader"
            >Estado</span
          ><span role="columnheader">Último acceso</span><span role="columnheader" class="sr-only">Acciones</span>
        </div>
        {#each list as u (u.id)}
          <div
            role="row"
            aria-label={u.email}
            class="col-span-full grid grid-cols-subgrid items-center gap-x-3 border-b py-3 last:border-b-0 lg:py-3.5 {u.isActive ? '' : 'text-muted-foreground'}"
          >
            <div role="cell" class="flex min-w-0 items-center gap-3">
              <span
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary text-[13px] font-semibold lg:hidden"
                aria-hidden="true">{initials(u.name)}</span
              >
              <div class="min-w-0">
                <p class="flex flex-wrap items-center gap-x-1.5 font-medium">{u.name}{@render flags(u)}</p>
                <p class="truncate text-[13px] text-subtle max-lg:hidden">{u.email}</p>
                <p class="truncate text-[13px] lg:hidden">
                  <span class="text-muted-foreground">{u.role === "ADMIN" ? "Admin" : "Usuario"} ·</span>
                  {@render status(u)}
                </p>
              </div>
            </div>
            <span role="cell" class="text-[15px] text-muted-foreground max-lg:hidden">{u.role === "ADMIN" ? "Admin" : "Usuario"}</span>
            <span role="cell" class="text-[13px] font-medium max-lg:hidden">{@render status(u)}</span>
            <span role="cell" class="text-[15px] text-muted-foreground max-lg:hidden" title={u.lastAccessAt ? `Desde ${formatShortDate(u.createdAt)}` : undefined}>
              {lastAccessLabel(u.lastAccessAt, now, formatShortDate)}
            </span>
            <div role="cell" class="-mr-2 justify-self-end"><UserActions user={actionsData(u, canEmail)} /></div>
          </div>
        {/each}
      </div>
    </section>

    <section class="space-y-3 lg:space-y-4">
      <h2 class="{heading} lg:text-lg lg:font-semibold lg:normal-case lg:tracking-normal lg:text-foreground">
        Ajustes del sistema
      </h2>
      <div class="divide-y">
        <div class="pb-4">
          <RegistrationToggle initial={allowRegistration} />
          {#if updated}
            <p class="mt-1 text-xs text-subtle">Cambiado el {formatShortDate(updated.at)} por {updated.byName}</p>
          {/if}
        </div>

        <div class="space-y-3 py-4">
          <div>
            <p class="font-medium">Correo saliente</p>
            {#if mail}
              <p class="text-[13px] text-success">
                <CircleCheck class="inline h-3.5 w-3.5 align-[-2px]" /> Configurado · {mail.host}:{mail.port}
                {mail.secure ? "(SSL)" : "(STARTTLS)"} · desde {mail.from}
              </p>
            {:else}
              <p class="text-[13px] text-subtle">
                <span class="font-medium text-muted-foreground">Desactivado.</span> Agrega SMTP_HOST, SMTP_PORT, SMTP_USER,
                SMTP_PASSWORD y MAIL_FROM al .env y reinicia. Mientras tanto, los usuarios nuevos se crean con contraseña
                temporal y no se puede recuperar la contraseña.
              </p>
            {/if}
          </div>
          {#if mail}<MailTest defaultTo={mailTestDefaultTo} />{/if}
        </div>

        <div class="space-y-3 pt-4">
          <div>
            <p class="font-medium">Respaldo del sistema</p>
            <p class="text-[13px] text-subtle">Todos los usuarios, sus datos y recibos, en un .zip.</p>
          </div>
          <GlobalImportExportPanel />
        </div>
      </div>
    </section>
  </div>
{/if}

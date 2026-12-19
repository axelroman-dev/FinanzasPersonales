<script lang="ts">
  import { formatDate } from "@finanzas/client/utils";
  import GlobalImportExportPanel from "#lib/components/admin/GlobalImportExportPanel.svelte";
  import MailTest from "#lib/components/admin/MailTest.svelte";
  import RegistrationToggle from "#lib/components/admin/RegistrationToggle.svelte";
  import Badge from "#lib/components/ui/Badge.svelte";
  import Card from "#lib/components/ui/Card.svelte";
  import { createAdminSettings } from "#lib/queries.ts";

  /** Configuración del sistema (ver /api/admin/settings) */
  const settings = createAdminSettings();
</script>

{#if settings.error}
  <p class="text-sm text-destructive">No se pudo cargar la configuración: {settings.error.message}</p>
{:else if !settings.data}
  <div class="h-64 rounded-lg bg-muted animate-pulse" aria-busy="true"></div>
{:else}
  {@const { allowRegistration, updated, mail, mailTestDefaultTo } = settings.data}
  <Card>
    <div class="flex flex-col space-y-1.5 p-6">
      <div class="text-lg font-semibold leading-none tracking-tight">Registro de usuarios</div>
      <div class="text-sm text-muted-foreground">Controla si nuevos usuarios pueden registrarse en la plataforma</div>
    </div>
    <div class="p-6 pt-0">
      <RegistrationToggle initial={allowRegistration} />
      {#if updated}
        <p class="text-xs text-muted-foreground mt-4 pt-4 border-t">
          Última actualización: {formatDate(updated.at)} por {updated.byName}
        </p>
      {/if}
    </div>
  </Card>

  <Card>
    <div class="flex flex-col space-y-1.5 p-6">
      <div class="flex items-center gap-2">
        <div class="text-lg font-semibold leading-none tracking-tight">Correo</div>
        <Badge variant={mail ? "success" : "secondary"}>{mail ? "Configurado" : "Desactivado"}</Badge>
      </div>
      <div class="text-sm text-muted-foreground">
        Se usa para invitar usuarios, verificar el correo en el registro, recuperar contraseñas y avisos de seguridad.
        Se configura con las variables SMTP_* del .env.
      </div>
    </div>
    <div class="p-6 pt-0 space-y-4">
      {#if mail}
        <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt class="text-muted-foreground">Servidor</dt>
          <dd class="break-all">{mail.host}:{mail.port} {mail.secure ? "(SSL)" : "(STARTTLS)"}</dd>
          <dt class="text-muted-foreground">Remitente</dt>
          <dd class="break-all">{mail.from}</dd>
        </dl>
        <!-- El admin del sistema no tiene un correo real -->
        <MailTest defaultTo={mailTestDefaultTo} />
      {:else}
        <p class="text-sm text-muted-foreground">
          Agrega SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD y MAIL_FROM al .env y reinicia la app. Mientras tanto,
          los usuarios nuevos se crean con contraseña temporal y la recuperación de contraseña está desactivada.
        </p>
      {/if}
    </div>
  </Card>

  <Card>
    <div class="flex flex-col space-y-1.5 p-6">
      <div class="text-lg font-semibold leading-none tracking-tight">Exportar e importar datos</div>
      <div class="text-sm text-muted-foreground">
        Descarga un backup completo del sistema, o restaura datos desde un archivo exportado previamente (.zip, o .json
        de versiones anteriores).
      </div>
    </div>
    <div class="p-6 pt-0">
      <GlobalImportExportPanel />
    </div>
  </Card>
{/if}

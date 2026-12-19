<script lang="ts">
  import { Plus } from "@lucide/svelte";
  import type { AdminUserDTO } from "@finanzas/api/lib/queries/admin";
  import { formatShortDate } from "@finanzas/client/utils";
  import CreateUserDialog from "#lib/components/admin/CreateUserDialog.svelte";
  import UserActions from "#lib/components/admin/UserActions.svelte";
  import Badge from "#lib/components/ui/Badge.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import Card from "#lib/components/ui/Card.svelte";
  import { createAdminUsers } from "#lib/queries.ts";

  /** Usuarios del sistema (ver /api/admin/users) */
  const users = createAdminUsers();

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
</script>

<!-- Marcas junto al nombre: invitación, admin del sistema y contraseña temporal -->
{#snippet flags(user: AdminUserDTO)}
  {#if user.invitePending}
    <Badge variant="warning" class="text-[10px]" title="Aún no crea su contraseña">Invitación pendiente</Badge>
  {/if}
  {#if user.isSystem}
    <Badge variant="outline" class="text-[10px]" title="Cuenta fija; la contraseña se configura en el .env">Sistema</Badge>
  {/if}
  {#if user.mustChangePassword}
    <Badge variant="outline" class="text-[10px]" title="Debe cambiarla al iniciar sesión por primera vez">
      Contraseña temporal
    </Badge>
  {/if}
{/snippet}

{#snippet roleBadge(role: string)}
  <Badge variant={role === "ADMIN" ? "default" : "secondary"}>{role === "ADMIN" ? "Admin" : "Usuario"}</Badge>
{/snippet}

{#snippet statusBadge(isActive: boolean)}
  <Badge variant={isActive ? "success" : "destructive"}>{isActive ? "Activo" : "Inactivo"}</Badge>
{/snippet}

{#if users.error}
  <p class="text-sm text-destructive">No se pudieron cargar los usuarios: {users.error.message}</p>
{:else if !users.data}
  <div class="h-64 rounded-lg bg-muted animate-pulse" aria-busy="true"></div>
{:else}
  {@const { users: list, canEmail } = users.data}
  <div class="flex items-center justify-between">
    <h2 class="text-lg font-semibold">Usuarios</h2>
    <CreateUserDialog canInvite={canEmail}>
      {#snippet trigger(props)}
        <Button {...props}><Plus class="h-4 w-4" />Nuevo usuario</Button>
      {/snippet}
    </CreateUserDialog>
  </div>

  <!-- Móvil y tablet: tarjetas; la tabla de 7 columnas no cabe -->
  <Card class="divide-y lg:hidden">
    {#each list as u (u.id)}
      <div class="flex gap-3 p-4">
        <div class="min-w-0 flex-1 space-y-2">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <p class="font-medium">{u.name}</p>
              {@render flags(u)}
            </div>
            <p class="truncate text-xs text-muted-foreground">{u.email}</p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            {@render roleBadge(u.role)}
            {@render statusBadge(u.isActive)}
          </div>
          <p class="text-xs text-muted-foreground">
            {u.accounts} cuenta(s) · {u.transactions} movimiento(s) · desde {formatShortDate(u.createdAt)}
          </p>
        </div>
        <div class="-mr-2 shrink-0 self-start">
          <UserActions user={actionsData(u, canEmail)} />
        </div>
      </div>
    {/each}
  </Card>

  <Card class="hidden lg:block">
    <div class="p-0">
      <table class="w-full">
        <thead>
          <tr class="border-b text-left text-xs font-medium text-muted-foreground">
            <th class="px-4 py-3">Usuario</th>
            <th class="px-4 py-3">Rol</th>
            <th class="px-4 py-3">Estado</th>
            <th class="px-4 py-3">Cuentas</th>
            <th class="px-4 py-3">Movimientos</th>
            <th class="px-4 py-3">Registro</th>
            <th class="px-4 py-3"></th>
          </tr>
        </thead>
        <tbody>
          {#each list as u (u.id)}
            <tr class="border-b last:border-0">
              <td class="px-4 py-3">
                <div class="flex items-center gap-2">
                  <div>
                    <p class="font-medium">{u.name}</p>
                    <p class="text-xs text-muted-foreground">{u.email}</p>
                  </div>
                  {@render flags(u)}
                </div>
              </td>
              <td class="px-4 py-3">{@render roleBadge(u.role)}</td>
              <td class="px-4 py-3">{@render statusBadge(u.isActive)}</td>
              <td class="px-4 py-3 text-sm">{u.accounts}</td>
              <td class="px-4 py-3 text-sm">{u.transactions}</td>
              <td class="px-4 py-3 text-sm text-muted-foreground">{formatShortDate(u.createdAt)}</td>
              <td class="px-4 py-3"><UserActions user={actionsData(u, canEmail)} /></td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </Card>
{/if}

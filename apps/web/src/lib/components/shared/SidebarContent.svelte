<script lang="ts">
  import { LogOut } from "@lucide/svelte";
  import { cn } from "@finanzas/client/utils";
  import type { UpdateInfo } from "@finanzas/api/lib/update-check";
  import WithTooltip from "./WithTooltip.svelte";

  import UpdateNotice from "./UpdateNotice.svelte";
  import { ADMIN_ITEMS, initials, isActive, NAV_ITEMS, type NavItem, type SidebarUser } from "./sidebar";

  /** Navegación + bloque de usuario, del menú lateral (en celular, la barra inferior y «Más») */
  let {
    user,
    update,
    pathname,
    onSignOut,
    collapsed = false,
  }: {
    user: SidebarUser;
    update: UpdateInfo | null;
    pathname: string;
    onSignOut: () => void;
    collapsed?: boolean;
  } = $props();

  /** Las rutas llevan la barra final (trailingSlash: "always") */
  const href = (p: string) => (p === "/" ? "/" : `${p}/`);
</script>

{#snippet navLink(item: NavItem)}
  {@const active = isActive(item, pathname)}
  <WithTooltip {collapsed} label={item.label}>
    {#snippet children(props)}
      <a
        {...props}
        href={href(item.href)}
        aria-label={collapsed ? item.label : undefined}
        aria-current={active ? "page" : undefined}
        class={cn(
          "flex items-center gap-3 rounded-md min-h-10 px-3 text-sm font-medium transition-colors",
          collapsed && "justify-center px-0",
          active
            ? "bg-secondary text-foreground"
            : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
        )}
      >
        <item.icon class="h-5 w-5 shrink-0" strokeWidth={1.6} />
        {#if !collapsed}{item.label}{/if}
      </a>
    {/snippet}
  </WithTooltip>
{/snippet}

<nav class={cn("flex-1 overflow-y-auto p-4 space-y-6", collapsed && "px-2")}>
  <div class="space-y-1">
    {#each NAV_ITEMS as item (item.href)}
      {@render navLink(item)}
    {/each}
  </div>

  {#if user.role === "ADMIN"}
    <div class="space-y-1 pt-2">
      {#if collapsed}
        <div class="mx-2 border-t"></div>
      {:else}
        <div class="px-3 pt-3 pb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Admin
        </div>
      {/if}
      {#each ADMIN_ITEMS as item (item.href)}
        {@render navLink(item)}
      {/each}
    </div>
  {/if}
</nav>

<div class={cn("border-t p-3 space-y-3", collapsed && "px-2")}>
  {#if update}<UpdateNotice {update} {collapsed} />{/if}

  <!-- Bloque del usuario -->
  <WithTooltip {collapsed} label={user.name}>
    {#snippet children(props)}
      <a
        {...props}
        href="/profile/"
        aria-label={collapsed ? "Perfil" : undefined}
        class={cn(
          "flex items-center gap-3 rounded-md p-2 transition-colors",
          collapsed && "justify-center",
          pathname.startsWith("/profile") ? "bg-secondary" : "hover:bg-secondary/50"
        )}
      >
        <div
          class="h-9 w-9 shrink-0 rounded-full bg-secondary flex items-center justify-center text-xs font-semibold"
        >
          {initials(user.name)}
        </div>
        {#if !collapsed}
          <div class="min-w-0 flex-1">
            <p class="text-sm font-medium truncate">{user.name}</p>
            <p class="text-xs text-muted-foreground truncate">{user.email}</p>
          </div>
        {/if}
      </a>
    {/snippet}
  </WithTooltip>

  <!-- Acciones (separadas del bloque de usuario) -->
  <div class="space-y-1">
    <WithTooltip {collapsed} label="Cerrar sesión">
      {#snippet children(props)}
        <button
          {...props}
          onclick={onSignOut}
          aria-label={collapsed ? "Cerrar sesión" : undefined}
          class={cn(
            "flex w-full items-center gap-3 rounded-md min-h-10 px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary/50 hover:text-destructive",
            collapsed && "justify-center px-0"
          )}
        >
          <LogOut class="h-5 w-5 shrink-0" strokeWidth={1.6} />
          {#if !collapsed}Cerrar sesión{/if}
        </button>
      {/snippet}
    </WithTooltip>
  </div>

  <p class={cn("px-3 text-xs tabular-nums text-subtle", collapsed && "px-0 text-center text-[10px]")}>
    {collapsed ? "" : "Versión "}v{import.meta.env.APP_VERSION}
  </p>
</div>

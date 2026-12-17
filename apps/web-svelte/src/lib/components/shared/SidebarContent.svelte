<script lang="ts">
  import {
    ArrowLeftRight,
    ArrowUpCircle,
    FolderTree,
    Heart,
    LayoutDashboard,
    LogOut,
    PanelLeftClose,
    PanelLeftOpen,
    PieChart,
    Receipt,
    Settings,
    Shield,
    UserPlus,
    Wallet,
  } from "@lucide/svelte";
  import { cn } from "@finanzas/client/utils";
  import type { UpdateInfo } from "@finanzas/api/lib/update-check";
  import WithTooltip from "./WithTooltip.svelte";

  import type { SidebarUser } from "./sidebar";

  /** Navegación + bloque de usuario, compartido entre el menú de escritorio y el del móvil */
  let {
    user,
    update,
    pathname,
    onSignOut,
    collapsed = false,
    onToggleCollapsed,
  }: {
    user: SidebarUser;
    update: UpdateInfo | null;
    pathname: string;
    onSignOut: () => void;
    collapsed?: boolean;
    onToggleCollapsed?: () => void;
  } = $props();

  const RELEASES_URL = "https://github.com/axelroman-dev/FinanzasPersonales/releases";

  const navItems = [
    { href: "/", label: "Dashboard", icon: LayoutDashboard },
    { href: "/transactions", label: "Movimientos", icon: ArrowLeftRight },
    { href: "/accounts", label: "Cuentas", icon: Wallet },
    { href: "/subscriptions", label: "Suscripciones", icon: Receipt },
    { href: "/wishlist", label: "Wishlist", icon: Heart },
    { href: "/categories", label: "Categorías", icon: FolderTree },
    { href: "/reports", label: "Reportes", icon: PieChart },
  ];

  const adminItems = [
    { href: "/admin", label: "Panel admin", icon: Shield, exact: true },
    { href: "/admin/users", label: "Usuarios", icon: UserPlus },
    { href: "/admin/settings", label: "Configuración", icon: Settings },
  ];

  /** Las rutas llevan la barra final (trailingSlash: "always") */
  const path = $derived(pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname);

  function initials(name: string): string {
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase() ?? "")
      .join("");
  }

  const href = (p: string) => (p === "/" ? "/" : `${p}/`);
</script>

{#snippet navLink(item: { href: string; label: string; icon: typeof Wallet }, active: boolean)}
  <WithTooltip {collapsed} label={item.label}>
    {#snippet children(props)}
      <a
        {...props}
        href={href(item.href)}
        aria-label={collapsed ? item.label : undefined}
        aria-current={active ? "page" : undefined}
        class={cn(
          "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
          collapsed && "justify-center px-0",
          active
            ? "bg-secondary text-foreground"
            : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
        )}
      >
        <item.icon class="h-4 w-4 shrink-0" />
        {#if !collapsed}{item.label}{/if}
      </a>
    {/snippet}
  </WithTooltip>
{/snippet}

<nav class={cn("flex-1 overflow-y-auto p-4 space-y-6", collapsed && "px-2")}>
  <div class="space-y-1">
    {#each navItems as item (item.href)}
      {@render navLink(item, item.href === "/" ? path === "/" : path.startsWith(item.href))}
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
      {#each adminItems as item (item.href)}
        {@render navLink(item, item.exact ? path === item.href : path.startsWith(item.href))}
      {/each}
    </div>
  {/if}
</nav>

<div class={cn("border-t p-3 space-y-3", collapsed && "px-2")}>
  {#if update}
    {@const label = `Nueva versión disponible: v${update.latest}`}
    <WithTooltip {collapsed} {label}>
      {#snippet children(props)}
        <a
          {...props}
          href={`${RELEASES_URL}/tag/v${update.latest}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={collapsed ? label : undefined}
          class={cn(
            "flex items-start gap-3 rounded-md border border-primary/30 bg-primary/10 p-3 text-sm transition-colors hover:bg-primary/15",
            collapsed && "justify-center p-2"
          )}
        >
          <ArrowUpCircle class="h-4 w-4 shrink-0 text-primary mt-0.5" />
          {#if !collapsed}
            <div class="min-w-0">
              <p class="font-medium">Nueva versión v{update.latest}</p>
              <p class="text-xs text-muted-foreground">
                Tienes la v{update.current}. Actualiza con <code class="font-mono">npm run prod:up</code>.
              </p>
            </div>
          {/if}
        </a>
      {/snippet}
    </WithTooltip>
  {/if}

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
          path === "/profile" ? "bg-secondary" : "hover:bg-secondary/50"
        )}
      >
        <div
          class="h-9 w-9 shrink-0 rounded-full bg-primary/20 flex items-center justify-center text-sm font-semibold text-primary"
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
    {#if onToggleCollapsed}
      <WithTooltip {collapsed} label="Expandir menú">
        {#snippet children(props)}
          <button
            {...props}
            onclick={onToggleCollapsed}
            aria-label={collapsed ? "Expandir menú" : undefined}
            class={cn(
              "flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary/50 hover:text-foreground",
              collapsed && "justify-center px-0"
            )}
          >
            {#if collapsed}
              <PanelLeftOpen class="h-4 w-4 shrink-0" />
            {:else}
              <PanelLeftClose class="h-4 w-4 shrink-0" />
              Colapsar menú
            {/if}
          </button>
        {/snippet}
      </WithTooltip>
    {/if}
    <WithTooltip {collapsed} label="Cerrar sesión">
      {#snippet children(props)}
        <button
          {...props}
          onclick={onSignOut}
          aria-label={collapsed ? "Cerrar sesión" : undefined}
          class={cn(
            "flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary/50 hover:text-destructive",
            collapsed && "justify-center px-0"
          )}
        >
          <LogOut class="h-4 w-4 shrink-0" />
          {#if !collapsed}Cerrar sesión{/if}
        </button>
      {/snippet}
    </WithTooltip>
  </div>

  <p class={cn("px-3 text-xs tabular-nums text-muted-foreground/60", collapsed && "px-0 text-center text-[10px]")}>
    {collapsed ? "" : "Versión "}v{import.meta.env.APP_VERSION}
  </p>
</div>

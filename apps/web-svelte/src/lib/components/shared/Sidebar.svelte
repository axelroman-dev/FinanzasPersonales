<script lang="ts">
  import { Dialog, Tooltip } from "bits-ui";
  import { LogOut, Menu, Wallet, X } from "@lucide/svelte";
  import { page } from "$app/state";
  import { cn, SIDEBAR_COOKIE } from "@finanzas/client/utils";
  import { signOutToLogin } from "@finanzas/client/session";
  import type { UpdateInfo } from "@finanzas/api/lib/update-check";
  import Button from "#lib/components/ui/Button.svelte";
  import DialogContent from "#lib/components/ui/DialogContent.svelte";
  import SidebarContent from "./SidebarContent.svelte";
  import type { SidebarUser } from "./sidebar";

  let {
    user,
    update,
    defaultCollapsed = false,
  }: { user: SidebarUser; update: UpdateInfo | null; defaultCollapsed?: boolean } = $props();

  let signOutOpen = $state(false);
  let mobileOpen = $state(false);
  // svelte-ignore state_referenced_locally
  let collapsed = $state(defaultCollapsed);

  const pathname = $derived(page.url.pathname);

  // Cerrar el menú del móvil al navegar
  $effect(() => {
    void pathname;
    mobileOpen = false;
  });

  function toggleCollapsed() {
    collapsed = !collapsed;
    document.cookie = `${SIDEBAR_COOKIE}=${collapsed ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
  }

  function openSignOut() {
    mobileOpen = false;
    signOutOpen = true;
  }
</script>

{#snippet logo(collapsed: boolean)}
  <a href="/" class="flex items-center gap-2 font-semibold" aria-label="Finanzas Personales">
    <div class="h-8 w-8 shrink-0 rounded-md bg-primary flex items-center justify-center text-primary-foreground">
      <Wallet class="h-4 w-4" />
    </div>
    {#if !collapsed}<span class="truncate text-lg">Finanzas Personales</span>{/if}
  </a>
{/snippet}

<Tooltip.Provider delayDuration={0}>
  <!-- Barra superior móvil -->
  <header
    class="md:hidden sticky top-[var(--safe-top)] z-40 flex h-14 items-center justify-between border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80"
  >
    {@render logo(false)}
    <button
      onclick={() => (mobileOpen = true)}
      class="rounded-md p-2 text-muted-foreground transition-colors hover:bg-secondary/50 hover:text-foreground"
      aria-label="Abrir menú"
    >
      <Menu class="h-5 w-5" />
    </button>
  </header>

  <!-- Menú del móvil -->
  <Dialog.Root bind:open={mobileOpen}>
    <Dialog.Portal>
      <Dialog.Overlay
        class="fixed inset-0 z-50 bg-black/60 md:hidden data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
      />
      <Dialog.Content
        class="fixed inset-y-0 left-0 z-50 flex w-72 pt-[var(--safe-top)] pb-[var(--safe-bottom)] max-w-[85vw] flex-col border-r bg-background shadow-lg md:hidden duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left"
      >
        <Dialog.Title class="sr-only">Menú de navegación</Dialog.Title>
        <Dialog.Description class="sr-only">Secciones de la aplicación</Dialog.Description>
        <div class="flex h-14 items-center justify-between border-b px-4">
          {@render logo(false)}
          <Dialog.Close
            class="rounded-md p-2 text-muted-foreground transition-colors hover:bg-secondary/50 hover:text-foreground"
            aria-label="Cerrar menú"
          >
            <X class="h-5 w-5" />
          </Dialog.Close>
        </div>
        <SidebarContent {user} {update} {pathname} onSignOut={openSignOut} />
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>

  <!-- Menú de escritorio -->
  <aside
    class={cn(
      "hidden md:flex h-screen shrink-0 flex-col border-r bg-card/50 sticky top-[var(--safe-top)] transition-[width] duration-200",
      collapsed ? "w-16" : "w-64"
    )}
  >
    <div class={cn("flex h-16 items-center border-b", collapsed ? "justify-center px-2" : "px-6")}>
      {@render logo(collapsed)}
    </div>
    <SidebarContent
      {user}
      {update}
      {pathname}
      onSignOut={openSignOut}
      {collapsed}
      onToggleCollapsed={toggleCollapsed}
    />
  </aside>

  <!-- Confirmación para cerrar sesión -->
  <Dialog.Root bind:open={signOutOpen}>
    <DialogContent>
      <div class="flex flex-col space-y-1.5 text-center sm:text-left">
        <Dialog.Title class="text-lg font-semibold leading-none tracking-tight">¿Cerrar sesión?</Dialog.Title>
        <Dialog.Description class="text-sm text-muted-foreground">
          Tendrás que volver a iniciar sesión para acceder a tu cuenta.
        </Dialog.Description>
      </div>
      <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="outline" onclick={() => (signOutOpen = false)}>Cancelar</Button>
        <Button variant="destructive" onclick={() => signOutToLogin()}>
          <LogOut class="h-4 w-4" />
          Sí, cerrar sesión
        </Button>
      </div>
    </DialogContent>
  </Dialog.Root>
</Tooltip.Provider>

<script lang="ts">
  import { Tooltip } from "bits-ui";
  import { PanelLeft, Wallet } from "@lucide/svelte";
  import { page } from "$app/state";
  import { cn, SIDEBAR_COOKIE } from "@finanzas/client/utils";
  import type { UpdateInfo } from "@finanzas/api/lib/update-check";
  import SidebarContent from "./SidebarContent.svelte";
  import SignOutDialog from "./SignOutDialog.svelte";
  import WithTooltip from "./WithTooltip.svelte";
  import type { SidebarUser } from "./sidebar";

  /** Menú lateral de escritorio. En celular se navega con TabBar */
  let {
    user,
    update,
    defaultCollapsed = false,
  }: { user: SidebarUser; update: UpdateInfo | null; defaultCollapsed?: boolean } = $props();

  let signOutOpen = $state(false);
  // svelte-ignore state_referenced_locally
  let collapsed = $state(defaultCollapsed);

  function toggleCollapsed() {
    collapsed = !collapsed;
    document.cookie = `${SIDEBAR_COOKIE}=${collapsed ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
  }
</script>

<Tooltip.Provider delayDuration={0}>
  <aside
    class={cn(
      "sticky top-[var(--safe-top)] hidden h-screen shrink-0 flex-col border-r bg-card transition-[width] duration-200 lg:flex",
      collapsed ? "w-[72px]" : "w-[248px]"
    )}
  >
    <div class={cn("flex h-16 shrink-0 items-center pt-2", collapsed ? "justify-center" : "justify-between pl-6 pr-4")}>
      {#if !collapsed}
        <a href="/" class="flex min-w-0 items-center gap-2.5 font-semibold" aria-label="Finanzas Personales">
          <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-primary text-primary-foreground">
            <Wallet class="h-3.5 w-3.5" />
          </span>
          <span class="truncate text-[15px] tracking-tight">Finanzas</span>
        </a>
      {/if}
      <WithTooltip {collapsed} label="Expandir menú">
        {#snippet children(props)}
          <button
            {...props}
            type="button"
            onclick={toggleCollapsed}
            aria-label={collapsed ? "Expandir menú" : "Colapsar menú"}
            class="flex h-9 w-9 items-center justify-center rounded-md text-subtle transition-colors hover:bg-secondary hover:text-foreground"
          >
            <PanelLeft class="h-[18px] w-[18px]" strokeWidth={1.6} />
          </button>
        {/snippet}
      </WithTooltip>
    </div>
    <SidebarContent {user} {update} pathname={page.url.pathname} onSignOut={() => (signOutOpen = true)} {collapsed} />
  </aside>
</Tooltip.Provider>

<SignOutDialog bind:open={signOutOpen} />

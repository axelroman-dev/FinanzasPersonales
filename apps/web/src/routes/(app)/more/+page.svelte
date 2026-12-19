<script lang="ts">
  import { ChevronRight, LogOut } from "@lucide/svelte";
  import { isNative } from "@finanzas/client/platform";
  import SignOutDialog from "#lib/components/shared/SignOutDialog.svelte";
  import UpdateNotice from "#lib/components/shared/UpdateNotice.svelte";
  import { ADMIN_ITEMS, initials, NAV_ITEMS, type NavItem } from "#lib/components/shared/sidebar.ts";
  import Button from "#lib/components/ui/Button.svelte";
  import { server } from "#lib/native-server.svelte.ts";
  import { createAvailableUpdate, createMe, createSubscriptions, createWishlist } from "#lib/queries.ts";

  /** «Más»: lo que no cabe en la barra inferior del celular */
  const me = createMe();
  const subscriptions = createSubscriptions();
  const wishlist = createWishlist();
  const update = createAvailableUpdate(() => me.data?.role === "ADMIN");

  const items = NAV_ITEMS.filter((i) => ["/subscriptions", "/wishlist", "/categories"].includes(i.href));
  const pending = $derived(
    subscriptions.data?.subscriptions.filter((s) => s.monthStatus === "PENDING").length ?? 0
  );
  const atTarget = $derived(wishlist.data?.summary.atTargetCount ?? 0);
  const host = isNative() && server.url ? new URL(server.url).host : window.location.host;

  let signOutOpen = $state(false);
</script>

{#snippet row(item: NavItem, note = "", noteClass = "")}
  <a href={`${item.href}/`} class="flex min-h-14 items-center gap-4 border-b text-base">
    <item.icon class="h-[22px] w-[22px] shrink-0 text-muted-foreground" strokeWidth={1.6} />
    <span class="flex-1">{item.label}</span>
    {#if note}<span class="text-[13px] {noteClass}">{note}</span>{/if}
  </a>
{/snippet}

<div class="mx-auto max-w-lg space-y-6 p-5 lg:py-10">
  <h1 class="page-title">Más</h1>

  {#if me.data}
    <a href="/profile/" class="flex items-center gap-3.5 rounded-xl border p-3.5">
      <span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-secondary font-semibold" aria-hidden="true">
        {initials(me.data.name)}
      </span>
      <span class="min-w-0 flex-1">
        <span class="block truncate font-semibold">{me.data.name}</span>
        <span class="block truncate text-[13px] text-subtle">{me.data.email} · Mi perfil</span>
      </span>
      <ChevronRight class="h-4 w-4 shrink-0 text-subtle" />
    </a>

    {#if update.data}<UpdateNotice update={update.data} />{/if}

    <nav aria-label="Más secciones" class="flex flex-col">
      {#each items as item (item.href)}
        {#if item.href === "/subscriptions" && pending > 0}
          {@render row(item, `◷ ${pending} por cobrar`, "text-warning")}
        {:else if item.href === "/wishlist" && atTarget > 0}
          {@render row(item, `✓ ${atTarget} en precio`, "text-success")}
        {:else}
          {@render row(item)}
        {/if}
      {/each}
      {#if me.data.role === "ADMIN"}
        {#each ADMIN_ITEMS as item (item.href)}{@render row(item)}{/each}
      {/if}
    </nav>
  {/if}

  <div class="space-y-1 text-[13px] text-subtle">
    <p>Conectado a <span class="font-medium text-muted-foreground">{host}</span></p>
    <p>Versión {import.meta.env.APP_VERSION}</p>
  </div>

  <Button variant="outline" class="h-12 w-full text-base" onclick={() => (signOutOpen = true)}>
    <LogOut class="h-5 w-5" strokeWidth={1.6} />
    Cerrar sesión
  </Button>
</div>

<SignOutDialog bind:open={signOutOpen} />

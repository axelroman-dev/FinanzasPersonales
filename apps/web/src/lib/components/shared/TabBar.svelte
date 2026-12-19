<script lang="ts">
  import { Menu } from "@lucide/svelte";
  import { page } from "$app/state";
  import { cn } from "@finanzas/client/utils";
  import { isActive, NAV_ITEMS, type NavItem } from "./sidebar";

  /** Barra inferior del celular: cuatro secciones y «Más» con las demás */
  const TABS = ["/", "/transactions", "/accounts", "/reports"];
  const tabs: NavItem[] = NAV_ITEMS.filter((item) => TABS.includes(item.href)).map((item) =>
    item.href === "/" ? { ...item, label: "Inicio" } : item
  );
  const pathname = $derived(page.url.pathname);
  // Lo que no tiene pestaña propia (Suscripciones, Mi perfil…) vive en «Más»
  const inMore = $derived(!tabs.some((item) => isActive(item, pathname)));
</script>

{#snippet tab(item: NavItem, active: boolean)}
  <a
    href={item.href === "/" ? "/" : `${item.href}/`}
    aria-current={active ? "page" : undefined}
    class={cn(
      "flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg text-[11px]",
      active ? "font-semibold text-primary" : "font-medium text-subtle"
    )}
  >
    <item.icon class="h-[22px] w-[22px]" strokeWidth={1.6} />
    {item.label}
  </a>
{/snippet}

<nav
  aria-label="Principal"
  class="fixed inset-x-0 bottom-0 z-40 border-t bg-card pb-[var(--safe-bottom)] pl-[var(--safe-left)] pr-[var(--safe-right)] lg:hidden"
>
  <div class="grid h-[var(--tab-bar)] grid-cols-5 px-2 py-1">
    {#each tabs as item (item.href)}{@render tab(item, isActive(item, pathname))}{/each}
    {@render tab({ href: "/more", label: "Más", icon: Menu }, inMore)}
  </div>
</nav>

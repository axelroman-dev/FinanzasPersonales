<script lang="ts">
  import type { Snippet } from "svelte";
  import { Wallet } from "@lucide/svelte";
  import { isNative } from "@finanzas/client/platform";

  /**
   * Marco de las páginas sin sesión: la marca arriba, el título y el
   * formulario al centro, y en la web el servidor abajo
   */
  let {
    eyebrow,
    eyebrowClass = "text-subtle",
    title,
    description,
    children,
  }: {
    eyebrow?: string;
    eyebrowClass?: string;
    title: string;
    description?: Snippet | string;
    children: Snippet;
  } = $props();

  const host = isNative() ? null : window.location.host;
</script>

<div class="flex min-h-dvh flex-col bg-background px-5 pb-[calc(1.5rem_+_var(--safe-bottom))] pt-[calc(1.5rem_+_var(--safe-top))] lg:px-10 lg:py-8">
  <div class="flex items-center gap-2.5 text-[15px] font-semibold">
    <span class="flex h-6 w-6 items-center justify-center rounded-md bg-primary text-primary-foreground">
      <Wallet class="h-3.5 w-3.5" />
    </span>
    <span><span class="sm:hidden">Finanzas</span><span class="max-sm:hidden">Finanzas Personales</span></span>
  </div>

  <main class="flex flex-1 flex-col pt-10 sm:items-center sm:justify-center sm:py-10">
    <div class="w-full sm:max-w-[380px]">
      {#if eyebrow}
        <p class="mb-2 text-xs font-semibold uppercase tracking-[0.08em] {eyebrowClass}">{eyebrow}</p>
      {/if}
      <h1 class="text-[28px] font-semibold leading-tight tracking-tight">{title}</h1>
      {#if typeof description === "string"}
        <p class="mt-2 text-[15px] text-muted-foreground">{description}</p>
      {:else if description}
        <div class="mt-2 text-[15px] text-muted-foreground">{@render description()}</div>
      {/if}
      <div class="mt-7">{@render children()}</div>
    </div>
  </main>

  {#if host}<p class="text-[13px] text-subtle max-sm:text-center">Autoalojado · {host}</p>{/if}
</div>

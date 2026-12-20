<script lang="ts">
  import { CircleAlert, Loader2 } from "@lucide/svelte";
  import { goto } from "$app/navigation";
  import { getApiBase, NetworkError } from "@finanzas/client/api/client";
  import { isNative } from "@finanzas/client/platform";
  import Button from "#lib/components/ui/Button.svelte";

  /**
   * Algo no se pudo cargar: qué pasó y cómo seguir. Sin conexión con el
   * servidor lo dice así, y en la app deja cambiar de servidor
   */
  let {
    what,
    error,
    retrying = false,
    onRetry,
  }: { what: string; error: Error; retrying?: boolean; onRetry: () => void } = $props();

  const offline = $derived(error instanceof NetworkError);
  const host = (() => {
    try {
      return new URL(getApiBase() || window.location.origin).host;
    } catch {
      return "El servidor";
    }
  })();
</script>

<div class="space-y-3">
  <div role="alert" class="flex gap-3 rounded-xl border border-destructive/60 p-4">
    <CircleAlert class="mt-0.5 h-[18px] w-[18px] shrink-0 text-destructive" />
    <div class="min-w-0 text-[15px]">
      <p class="font-semibold">{offline ? "No pudimos conectar con tu servidor" : `No pudimos cargar ${what}`}</p>
      <p class="mt-0.5 text-muted-foreground">
        {#if offline}
          {host} no responde. Revisa tu conexión o que el servidor esté encendido{isNative()
            ? "."
            : " y que acepte este origen en CORS_ORIGINS."}
        {:else}
          {error.message}. Tus datos están a salvo.
        {/if}
      </p>
    </div>
  </div>
  <div class="flex gap-3 [&>*]:flex-1 sm:[&>*]:flex-none">
    <Button onclick={onRetry} disabled={retrying}>
      {#if retrying}<Loader2 class="h-4 w-4 animate-spin" />{/if}
      Reintentar
    </Button>
    {#if offline && isNative()}
      <Button variant="outline" onclick={() => goto("/login/")}>Cambiar servidor</Button>
    {/if}
  </div>
</div>

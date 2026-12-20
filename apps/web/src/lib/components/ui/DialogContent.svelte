<script lang="ts">
  import { Dialog } from "bits-ui";
  import { X } from "@lucide/svelte";
  import { cn } from "@finanzas/client/utils";

  /**
   * El contenido de un modal, con el fondo y el botón de cerrar. `sheet`: en
   * el celular es una hoja que sale de abajo, para formularios largos.
   */
  let { class: className, sheet = false, children, ...rest }: Dialog.ContentProps & { sheet?: boolean } = $props();

  // En el navegador del celular el teclado tapa la página sin encogerla: la
  // hoja toma solo lo que queda a la vista. Con zoom no, que cambia lo mismo
  let visible = $state<string>("100dvh");
  $effect(() => {
    const viewport = window.visualViewport;
    if (!sheet || !viewport) return;
    const measure = () => {
      if (viewport.scale === 1) visible = `${viewport.height}px`;
    };
    measure();
    viewport.addEventListener("resize", measure);
    return () => viewport.removeEventListener("resize", measure);
  });
</script>

<Dialog.Portal>
  <Dialog.Overlay
    class="fixed inset-0 z-50 bg-black/60 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
  />
  <!-- Anclado arriba, no centrado (ver DialogContent de apps/web). Sin el
       `contain: layout` que bits-ui pone en línea: haría del diálogo el marco
       de lo que flota dentro (calendario, listas) y lo recortaría -->
  <Dialog.Content
    style={sheet ? `--sheet: calc(${visible} - 2rem - var(--safe-top))` : undefined}
    class={cn(
      "fixed inset-x-0 top-[calc(0.75rem_+_var(--safe-top))] z-50 mx-auto grid max-h-[calc(100dvh_-_1.5rem_-_var(--safe-top)_-_var(--safe-bottom))] w-[calc(100%-1.5rem)] max-w-lg gap-4 overflow-y-auto overscroll-contain rounded-xl border bg-background p-6 duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 sm:top-[8dvh] sm:max-h-[84dvh] sm:w-full has-[[data-dialog-actions]]:pb-0 ![contain:none]",
      sheet &&
        "max-sm:top-[calc(2rem_+_var(--safe-top))] max-sm:h-[var(--sheet)] max-sm:max-h-none max-sm:w-full max-sm:grid-rows-[auto_1fr] max-sm:rounded-b-none max-sm:rounded-t-[20px] max-sm:border-x-0 max-sm:border-b-0 max-sm:p-5 max-sm:data-[state=open]:slide-in-from-bottom-10",
      className
    )}
    {...rest}
  >
    {@render children?.()}
    <Dialog.Close
      class="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none"
    >
      <X class="h-4 w-4" />
      <span class="sr-only">Cerrar</span>
    </Dialog.Close>
  </Dialog.Content>
</Dialog.Portal>

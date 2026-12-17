<script lang="ts">
  import { Dialog } from "bits-ui";
  import { X } from "@lucide/svelte";
  import { cn } from "@finanzas/client/utils";

  /** El contenido de un modal, con el fondo y el botón de cerrar (como DialogContent de apps/web) */
  let { class: className, children, ...rest }: Dialog.ContentProps = $props();
</script>

<Dialog.Portal>
  <Dialog.Overlay
    class="fixed inset-0 z-50 bg-black/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
  />
  <!-- Anclado arriba, no centrado (ver DialogContent de apps/web). Sin el
       `contain: layout` que bits-ui pone en línea: haría del diálogo el marco
       de lo que flota dentro (calendario, listas) y lo recortaría -->
  <Dialog.Content
    class={cn(
      "fixed inset-x-0 top-[calc(0.75rem_+_var(--safe-top))] z-50 mx-auto grid max-h-[calc(100dvh_-_1.5rem_-_var(--safe-top)_-_var(--safe-bottom))] w-[calc(100%-1.5rem)] max-w-lg gap-4 overflow-y-auto overscroll-contain rounded-lg border bg-background p-6 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 sm:top-[8dvh] sm:max-h-[84dvh] sm:w-full has-[[data-dialog-actions]]:pb-0 ![contain:none]",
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

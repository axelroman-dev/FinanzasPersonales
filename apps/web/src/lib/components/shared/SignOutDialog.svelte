<script lang="ts">
  import { Dialog } from "bits-ui";
  import { LogOut } from "@lucide/svelte";
  import { signOutToLogin } from "@finanzas/client/session";
  import Button from "#lib/components/ui/Button.svelte";
  import DialogContent from "#lib/components/ui/DialogContent.svelte";

  /** Confirmación para cerrar sesión (menú lateral y «Más») */
  let { open = $bindable(false) }: { open?: boolean } = $props();
</script>

<Dialog.Root bind:open>
  <DialogContent>
    <div class="flex flex-col space-y-1.5 text-center sm:text-left">
      <Dialog.Title class="text-lg font-semibold leading-none tracking-tight">¿Cerrar sesión?</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground">
        Tendrás que volver a iniciar sesión para acceder a tu cuenta.
      </Dialog.Description>
    </div>
    <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
      <Button variant="outline" onclick={() => (open = false)}>Cancelar</Button>
      <Button variant="destructive" onclick={() => signOutToLogin()}>
        <LogOut class="h-4 w-4" />
        Sí, cerrar sesión
      </Button>
    </div>
  </DialogContent>
</Dialog.Root>

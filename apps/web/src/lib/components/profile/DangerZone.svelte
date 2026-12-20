<script lang="ts">
  import { Eraser, Trash2 } from "@lucide/svelte";
  import { signOutToLogin } from "@finanzas/client/session";
  import { CLEAR_CONFIRMATION, DELETE_CONFIRMATION } from "@finanzas/shared/danger-zone";
  import { useRefreshData } from "#lib/queries.ts";
  import DangerAction from "./DangerAction.svelte";

  let { canDelete }: { canDelete: boolean } = $props();
  const refreshData = useRefreshData();
</script>

<div class="divide-y rounded-xl border">
  <DangerAction
    title="Limpiar mis datos"
    description="Borra tus cuentas, movimientos, suscripciones y wishlist, y deja las categorías predeterminadas. Tu usuario se conserva."
    buttonLabel="Limpiar datos"
    icon={Eraser}
    endpoint="/api/profile/clear"
    confirmation={CLEAR_CONFIRMATION}
    onDone={() => refreshData()}
  />
  {#if canDelete}
    <DangerAction
      title="Eliminar mi cuenta"
      description="Borra tu usuario y todos tus datos, y cierra la sesión."
      buttonLabel="Eliminar cuenta"
      icon={Trash2}
      endpoint="/api/profile/delete"
      confirmation={DELETE_CONFIRMATION}
      onDone={() => signOutToLogin()}
    />
  {/if}
</div>

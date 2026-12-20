<script lang="ts">
  import { useQueryClient } from "@tanstack/svelte-query";
  import ErrorBox from "./ErrorBox.svelte";

  /** `what`: qué no se cargó, p. ej. "las cuentas". Reintentar vuelve a pedir lo de la página */
  let { what, error }: { what: string; error: Error } = $props();

  const queryClient = useQueryClient();
  let retrying = $state(false);

  async function onRetry() {
    retrying = true;
    await queryClient.refetchQueries({ type: "active" });
    retrying = false;
  }
</script>

<div class="mx-auto max-w-[1136px] px-5 pb-28 pt-6 lg:px-12 lg:pb-14 lg:pt-10">
  <div class="max-w-2xl"><ErrorBox {what} {error} {retrying} {onRetry} /></div>
</div>

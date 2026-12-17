<script lang="ts">
  import PendingPage from "#lib/components/shared/PendingPage.svelte";
  import { createMe } from "#lib/queries.ts";

  // El marco ya cargó el usuario: aquí sale del caché
  const me = createMe();
</script>

<PendingPage title={`Hola, ${me.data?.name.split(" ")[0] ?? ""}`} subtitle="Resumen de tus finanzas" />

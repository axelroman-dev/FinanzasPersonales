<script lang="ts">
  import { goto } from "$app/navigation";

  /** Ruta vieja: usuarios y ajustes viven ahora en /admin/ */
  goto("/admin/", { replace: true });
</script>

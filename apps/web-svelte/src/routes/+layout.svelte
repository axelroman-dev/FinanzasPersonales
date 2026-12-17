<script lang="ts">
  import "@fontsource-variable/inter";
  import "../app.css";
  import type { Snippet } from "svelte";
  import { QueryClientProvider } from "@tanstack/svelte-query";
  // Conecta la sesión por token (web y apps nativas)
  import "@finanzas/client/session";
  import ConfirmHost from "#lib/components/shared/ConfirmHost.svelte";
  import { makeQueryClient } from "#lib/queries.ts";

  let { children }: { children: Snippet } = $props();
  const queryClient = makeQueryClient();
</script>

<QueryClientProvider client={queryClient}>
  {@render children()}
  <ConfirmHost />
</QueryClientProvider>

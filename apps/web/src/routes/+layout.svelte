<script lang="ts">
  import "#lib/fonts/inter.css";
  import "../app.css";
  import type { Snippet } from "svelte";
  import { QueryClientProvider } from "@tanstack/svelte-query";
  // Conecta la sesión por token (web y apps nativas)
  import "@finanzas/client/session";
  import ConfirmHost from "#lib/components/shared/ConfirmHost.svelte";
  import { makeQueryClient } from "#lib/queries.ts";
  import { watchTheme } from "#lib/theme.svelte.ts";

  let { children }: { children: Snippet } = $props();
  const queryClient = makeQueryClient();

  $effect(() => watchTheme());
</script>

<QueryClientProvider client={queryClient}>
  {@render children()}
  <ConfirmHost />
</QueryClientProvider>

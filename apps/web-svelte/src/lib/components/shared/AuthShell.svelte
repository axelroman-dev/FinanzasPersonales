<script lang="ts">
  import type { Snippet } from "svelte";
  import { Wallet } from "@lucide/svelte";

  /** Marco de las páginas sin sesión (login, recuperar contraseña…) */
  let { subtitle, children }: { subtitle: string; children: Snippet } = $props();
</script>

<div class="min-h-screen flex items-center justify-center bg-background p-4">
  <div class="w-full max-w-sm">
    <div class="mb-8 text-center">
      <div
        class="mx-auto h-12 w-12 rounded-lg bg-primary flex items-center justify-center text-primary-foreground mb-4"
      >
        <Wallet class="h-6 w-6" />
      </div>
      <h1 class="text-2xl font-bold">Finanzas Personales</h1>
      <p class="text-sm text-muted-foreground mt-1">{subtitle}</p>
    </div>
    {@render children()}
  </div>
</div>

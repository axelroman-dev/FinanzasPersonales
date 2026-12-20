<script lang="ts">
  import { Loader2, Send } from "@lucide/svelte";
  import { apiFetch } from "@finanzas/client/api/client";
  import Button from "#lib/components/ui/Button.svelte";
  import Input from "#lib/components/ui/Input.svelte";

  /** Manda un correo de prueba a la dirección indicada */
  let { defaultTo }: { defaultTo: string } = $props();

  // svelte-ignore state_referenced_locally
  let to = $state(defaultTo);
  let pending = $state(false);
  let result = $state<{ ok: boolean; text: string } | null>(null);

  async function onsubmit(e: SubmitEvent) {
    e.preventDefault();
    pending = true;
    result = null;
    try {
      const res = await apiFetch("/api/admin/mail-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to }),
      });
      const data = await res.json().catch(() => ({}));
      result = res.ok
        ? { ok: true, text: `Enviado a ${to}. Revisa la bandeja de entrada (y spam).` }
        : { ok: false, text: data.error || "No se pudo enviar" };
    } catch {
      result = { ok: false, text: "No se pudo enviar" };
    } finally {
      pending = false;
    }
  }
</script>

<form {onsubmit} class="space-y-3">
  <div class="flex max-w-2xl flex-col gap-3 sm:flex-row">
    <Input type="email" required bind:value={to} placeholder="correo@ejemplo.com" aria-label="Enviar la prueba a" />
    <Button type="submit" variant="outline" disabled={pending} class="shrink-0">
      {#if pending}<Loader2 class="h-4 w-4 animate-spin" />{:else}<Send class="h-4 w-4" />{/if}
      Enviar correo de prueba
    </Button>
  </div>
  {#if result}
    <p class="text-sm {result.ok ? 'text-success' : 'text-destructive'}">{result.text}</p>
  {/if}
</form>

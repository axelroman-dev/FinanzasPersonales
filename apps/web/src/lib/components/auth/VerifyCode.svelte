<script lang="ts">
  import { apiFetch } from "@finanzas/client/api/client";
  import Button from "#lib/components/ui/Button.svelte";

  /** Paso 2 del registro: escribir el código que llegó al correo */
  let { email, onVerified }: { email: string; onVerified: () => Promise<void> } = $props();

  /** Segundos que hay que esperar para pedir otro código (igual que el servidor) */
  const RESEND_COOLDOWN_S = 60;

  let code = $state("");
  let pending = $state(false);
  let focused = $state(false);
  let error = $state<string | null>(null);
  let notice = $state<string | null>(null);
  let cooldown = $state(RESEND_COOLDOWN_S);
  let input = $state<HTMLInputElement>();

  // Al llegar a este paso, el código es lo único que falta escribir
  $effect(() => input?.focus());

  $effect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => (cooldown -= 1), 1000);
    return () => clearTimeout(t);
  });

  async function verify(value: string) {
    pending = true;
    error = null;
    notice = null;
    try {
      const res = await apiFetch("/api/register/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code: value }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        error = body.error || "No se pudo verificar el código";
        code = "";
        pending = false;
        return;
      }
      await onVerified();
    } catch {
      error = "No se pudo verificar el código";
      pending = false;
    }
  }

  async function resend() {
    error = null;
    notice = null;
    const res = await apiFetch("/api/register/resend", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      error = body.error || "No se pudo reenviar el código";
      return;
    }
    code = "";
    notice = "Te enviamos un código nuevo.";
    cooldown = RESEND_COOLDOWN_S;
  }

  function oninput(e: Event & { currentTarget: HTMLInputElement }) {
    const digits = e.currentTarget.value.replace(/\D/g, "").slice(0, 6);
    code = digits;
    e.currentTarget.value = digits;
    // Al completar los 6 dígitos se envía solo
    if (digits.length === 6 && !pending) verify(digits);
  }

  const timer = $derived(`${Math.floor(cooldown / 60)}:${String(cooldown % 60).padStart(2, "0")}`);
</script>

<form
  onsubmit={(e) => {
    e.preventDefault();
    if (code.length === 6) verify(code);
  }}
  class="space-y-4"
>
  <!-- Un solo campo (pegar y autocompletar funcionan); las casillas son solo lo que se ve -->
  <div class="relative">
    <input
      id="code"
      aria-label="Código"
      value={code}
      {oninput}
      onfocus={() => (focused = true)}
      onblur={() => (focused = false)}
      inputmode="numeric"
      autocomplete="one-time-code"
      maxlength={6}
      bind:this={input}
      class="peer absolute inset-0 z-10 h-full w-full cursor-text opacity-0"
    />
    <div class="grid grid-cols-6 gap-2" aria-hidden="true">
      {#each Array.from({ length: 6 }, (_, i) => i) as i (i)}
        {@const active = focused && (i === code.length || (code.length === 6 && i === 5))}
        <div
          class="flex aspect-square max-h-14 items-center justify-center rounded-lg border bg-card text-2xl font-semibold tabular-nums {active
            ? 'border-primary ring-1 ring-primary'
            : 'border-input'}"
        >
          {#if code[i]}{code[i]}{:else if active}<span class="h-6 w-px animate-pulse bg-foreground"></span>{/if}
        </div>
      {/each}
    </div>
  </div>

  {#if error}
    <div class="rounded-md border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
  {/if}
  {#if notice}<p class="text-sm text-success">{notice}</p>{/if}

  <Button type="submit" size="lg" disabled={pending || code.length !== 6} class="w-full">
    {pending ? "Verificando..." : "Verificar y crear cuenta"}
  </Button>

  <p class="text-sm text-muted-foreground">
    ¿No llegó? Revisa spam o
    <button
      type="button"
      onclick={resend}
      disabled={cooldown > 0}
      class="font-medium text-primary hover:underline disabled:font-normal disabled:text-subtle disabled:no-underline"
    >
      {cooldown > 0 ? `reenvía en ${timer}` : "reenvía el código"}
    </button>
  </p>
</form>

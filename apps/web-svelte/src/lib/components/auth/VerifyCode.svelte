<script lang="ts">
  import { MailCheck } from "@lucide/svelte";
  import { apiFetch } from "@finanzas/client/api/client";
  import Button from "#lib/components/ui/Button.svelte";
  import Input from "#lib/components/ui/Input.svelte";
  import Label from "#lib/components/ui/Label.svelte";

  /** Paso 2 del registro: escribir el código que llegó al correo */
  let {
    email,
    onBack,
    onVerified,
  }: { email: string; onBack: () => void; onVerified: () => Promise<void> } = $props();

  /** Segundos que hay que esperar para pedir otro código (igual que el servidor) */
  const RESEND_COOLDOWN_S = 60;

  let code = $state("");
  let pending = $state(false);
  let error = $state<string | null>(null);
  let notice = $state<string | null>(null);
  let cooldown = $state(RESEND_COOLDOWN_S);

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
</script>

<form
  onsubmit={(e) => {
    e.preventDefault();
    if (code.length === 6) verify(code);
  }}
  class="space-y-4"
>
  <div class="space-y-2 text-center">
    <MailCheck class="mx-auto h-10 w-10 text-primary" />
    <p class="text-sm">
      Te enviamos un código de 6 dígitos a <span class="font-medium">{email}</span>. Vence en 15 minutos.
    </p>
    <p class="text-xs text-muted-foreground">¿No llega? Revisa tu carpeta de spam.</p>
  </div>

  <div class="space-y-2">
    <Label for="code">Código</Label>
    <!-- svelte-ignore a11y_autofocus -->
    <Input
      id="code"
      value={code}
      {oninput}
      inputmode="numeric"
      autocomplete="one-time-code"
      maxlength={6}
      placeholder="000000"
      autofocus
      class="h-12 text-center font-mono text-2xl tracking-[0.5em]"
    />
  </div>

  {#if error}
    <div class="rounded-md bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">{error}</div>
  {/if}
  {#if notice}<p class="text-center text-sm text-primary">{notice}</p>{/if}

  <Button type="submit" disabled={pending || code.length !== 6} class="w-full">
    {pending ? "Verificando..." : "Confirmar y crear cuenta"}
  </Button>

  <div class="flex items-center justify-between text-sm">
    <button type="button" onclick={onBack} class="text-muted-foreground hover:text-foreground">Cambiar datos</button>
    <button
      type="button"
      onclick={resend}
      disabled={cooldown > 0}
      class="text-primary hover:underline disabled:text-muted-foreground disabled:no-underline"
    >
      {cooldown > 0 ? `Reenviar código (${cooldown}s)` : "Reenviar código"}
    </button>
  </div>
</form>

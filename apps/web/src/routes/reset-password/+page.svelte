<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { apiFetch } from "@finanzas/client/api/client";
  import AuthShell from "#lib/components/shared/AuthShell.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import Input from "#lib/components/ui/Input.svelte";
  import Label from "#lib/components/ui/Label.svelte";
  import { createEmailLink } from "#lib/queries.ts";

  /** Crear una contraseña nueva con el enlace que llegó al correo */
  const token = page.url.searchParams.get("token") ?? "";
  const link = createEmailLink<{ email: string }>("/api/password/reset", token);
  let pending = $state(false);
  let error = $state<string | null>(null);

  async function onsubmit(e: SubmitEvent & { currentTarget: HTMLFormElement }) {
    e.preventDefault();
    error = null;
    const data = new FormData(e.currentTarget);
    const password = String(data.get("password") ?? "");
    if (password.length < 8) {
      error = "La contraseña debe tener al menos 8 caracteres";
      return;
    }
    if (password !== data.get("confirm")) {
      error = "Las contraseñas no coinciden";
      return;
    }
    pending = true;
    try {
      const res = await apiFetch("/api/password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        error = body.error || "No se pudo guardar. Intenta de nuevo.";
        pending = false;
        return;
      }
      await goto("/login/?reset=1");
    } catch {
      error = "No se pudo guardar. Intenta de nuevo.";
      pending = false;
    }
  }
</script>

<AuthShell eyebrow="Recuperar acceso" title={link.data || link.isPending ? "Crea una contraseña nueva" : "Enlace vencido"}>
  {#if link.isPending}
    <!-- Revisando el enlace -->
  {:else if link.data}
    <form {onsubmit} class="space-y-4">
      <!-- Para que el gestor de contraseñas la guarde con el usuario correcto -->
      <input type="email" name="username" value={link.data.email} autocomplete="username" readonly hidden />
      <p class="-mt-3 text-[15px] text-muted-foreground">
        Cuenta: <span class="font-medium text-foreground">{link.data.email}</span>
      </p>
      <div class="space-y-2">
        <Label for="password">Contraseña nueva</Label>
        <Input
          id="password"
          name="password"
          type="password"
          required
          minlength={8}
          autocomplete="new-password"
          placeholder="Mínimo 8 caracteres"
        />
      </div>
      <div class="space-y-2">
        <Label for="confirm">Confirmar contraseña</Label>
        <Input id="confirm" name="confirm" type="password" required minlength={8} autocomplete="new-password" />
      </div>
      {#if error}
        <div class="rounded-md border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
      {/if}
      <Button type="submit" size="lg" disabled={pending} class="w-full">{pending ? "Guardando..." : "Guardar contraseña"}</Button>
    </form>
  {:else}
    <div class="space-y-4">
      <p class="text-[15px] text-muted-foreground">
        Este enlace no es válido o ya venció. Los enlaces duran 1 hora y solo se pueden usar una vez.
      </p>
      <a href="/forgot-password/" class="text-sm font-medium text-primary hover:underline">Pedir un enlace nuevo</a>
    </div>
  {/if}
</AuthShell>

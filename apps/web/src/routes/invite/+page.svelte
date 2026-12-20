<script lang="ts">
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { useQueryClient } from "@tanstack/svelte-query";
  import { apiFetch } from "@finanzas/client/api/client";
  import { signInWithPassword } from "@finanzas/client/session";
  import AuthShell from "#lib/components/shared/AuthShell.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import Input from "#lib/components/ui/Input.svelte";
  import Label from "#lib/components/ui/Label.svelte";
  import { createEmailLink } from "#lib/queries.ts";

  /** Aceptar una invitación: crear la contraseña y entrar */
  const token = page.url.searchParams.get("token") ?? "";
  const invite = createEmailLink<{ name: string; email: string }>("/api/invite/accept", token);
  const queryClient = useQueryClient();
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
      const res = await apiFetch("/api/invite/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        error = body.error || "No se pudo guardar. Intenta de nuevo.";
        pending = false;
        return;
      }
      // Entra directo con la contraseña que acaba de crear
      const login = await signInWithPassword(body.email, password);
      queryClient.clear();
      await goto(login.ok ? "/" : "/login/");
    } catch {
      error = "No se pudo guardar. Intenta de nuevo.";
      pending = false;
    }
  }
</script>

{#if invite.isPending}
  <div class="min-h-screen" aria-busy="true"></div>
{:else}
  <AuthShell eyebrow="Invitación" title={invite.data ? "Crea tu contraseña" : "Invitación vencida"}>
    {#if invite.data}
      <form {onsubmit} class="space-y-4">
        <!-- Para que el gestor de contraseñas la guarde con el usuario correcto -->
        <input type="email" name="username" value={invite.data.email} autocomplete="username" readonly hidden />
        <p class="-mt-3 text-[15px] text-muted-foreground">
          Hola, <span class="font-medium text-foreground">{invite.data.name.split(" ")[0]}</span>. Crea tu contraseña
          para entrar con <span class="font-medium text-foreground">{invite.data.email}</span>.
        </p>
        <div class="space-y-2">
          <Label for="password">Contraseña</Label>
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
          <div class="rounded-md border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </div>
        {/if}
        <Button type="submit" size="lg" disabled={pending} class="w-full">
          {pending ? "Guardando..." : "Crear contraseña y entrar"}
        </Button>
      </form>
    {:else}
      <p class="text-[15px] text-muted-foreground">
        Esta invitación no es válida o ya venció (duran 7 días y solo se pueden usar una vez). Pide al administrador que
        te la reenvíe.
      </p>
    {/if}
  </AuthShell>
{/if}

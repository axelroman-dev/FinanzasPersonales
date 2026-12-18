<script lang="ts">
  import { Dialog } from "bits-ui";
  import { Loader2, Mail } from "@lucide/svelte";
  import { apiFetch } from "@finanzas/client/api/client";
  import Button from "#lib/components/ui/Button.svelte";
  import DialogContent from "#lib/components/ui/DialogContent.svelte";
  import Input from "#lib/components/ui/Input.svelte";
  import Label from "#lib/components/ui/Label.svelte";
  import Select from "#lib/components/ui/Select.svelte";
  import { alert } from "#lib/confirm.svelte.ts";
  import { useRefreshData } from "#lib/queries.ts";

  /** Formulario para crear un usuario: invitación por correo o contraseña temporal */
  let { canInvite, onClose }: { canInvite: boolean; onClose: () => void } = $props();

  const refreshData = useRefreshData();
  let pending = $state(false);
  let error = $state<string | null>(null);
  let name = $state("");
  let email = $state("");
  let password = $state("");
  let role = $state<"USER" | "ADMIN">("USER");
  // Con correo, por defecto se invita; la contraseña temporal queda como opción
  // svelte-ignore state_referenced_locally
  let invite = $state(canInvite);

  const roleOptions = [
    { value: "USER", label: "Usuario" },
    { value: "ADMIN", label: "Administrador" },
  ];

  async function onsubmit(e: SubmitEvent) {
    e.preventDefault();
    error = null;
    pending = true;
    const res = await apiFetch("/api/admin/users/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, role, ...(!invite && { password }) }),
    });
    const data = await res.json().catch(() => ({}));
    pending = false;
    if (!res.ok) {
      error = data.error || "Error al crear usuario";
      return;
    }
    onClose();
    refreshData();
    if (data.invited && !data.inviteSent) {
      alert({
        title: "Usuario creado, pero el correo no se envió",
        description: "Revisa la configuración de correo y reenvía la invitación desde el menú del usuario.",
      });
    }
  }
</script>

<DialogContent>
  <div class="flex flex-col space-y-1.5 text-center sm:text-left">
    <Dialog.Title class="text-lg font-semibold leading-none tracking-tight">Crear nuevo usuario</Dialog.Title>
    <Dialog.Description class="text-sm text-muted-foreground">
      {invite
        ? "Le enviaremos un correo para que cree su propia contraseña."
        : "Deberá cambiar la contraseña temporal al iniciar sesión por primera vez."}
    </Dialog.Description>
  </div>

  <form {onsubmit} class="space-y-4">
    <div class="space-y-2">
      <Label for="name">Nombre</Label>
      <Input id="name" bind:value={name} required maxlength={100} placeholder="Ej. Juan Pérez" autocomplete="off" />
    </div>

    <div class="space-y-2">
      <Label for="email">Email</Label>
      <!-- Es el email de otra persona: que el navegador no ponga el tuyo -->
      <Input id="email" type="email" bind:value={email} required placeholder="juan@ejemplo.com" autocomplete="off" />
    </div>

    {#if invite}
      <div class="flex gap-3 rounded-md border border-dashed p-3 text-sm">
        <Mail class="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <div class="space-y-1">
          <p>
            Recibirá una invitación en su correo para crear su contraseña. El enlace vence en 7 días y lo puedes
            reenviar desde la lista.
          </p>
          <button type="button" class="text-xs text-primary hover:underline" onclick={() => (invite = false)}>
            Mejor poner una contraseña temporal
          </button>
        </div>
      </div>
    {:else}
      <div class="space-y-2">
        <Label for="password">Contraseña temporal</Label>
        <!-- Contraseña nueva: que el gestor de contraseñas no rellene la tuya -->
        <Input
          id="password"
          type="password"
          bind:value={password}
          required
          minlength={8}
          placeholder="Mínimo 8 caracteres"
          autocomplete="new-password"
        />
        <p class="text-xs text-muted-foreground">El usuario deberá cambiarla en su primer inicio de sesión</p>
      </div>
      {#if canInvite}
        <button type="button" class="-mt-2 text-xs text-primary hover:underline" onclick={() => (invite = true)}>
          Mejor enviar una invitación por correo
        </button>
      {/if}
    {/if}

    <div class="space-y-2">
      <Label>Rol</Label>
      <Select value={role} onValueChange={(v) => (role = v as "USER" | "ADMIN")} options={roleOptions} />
    </div>

    {#if error}
      <div class="rounded-md bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">{error}</div>
    {/if}

    <!-- Fijos abajo: siguen a la vista con el teclado del celular abierto -->
    <div
      data-dialog-actions=""
      class="sticky bottom-0 z-10 -mx-6 flex flex-col-reverse gap-3 border-t bg-background px-6 py-4 sm:flex-row sm:items-center justify-end [&>*:empty]:hidden [&>*]:w-full sm:[&>*]:w-auto"
    >
      <Button variant="outline" onclick={onClose}>Cancelar</Button>
      <Button type="submit" disabled={pending}>
        {#if pending}<Loader2 class="h-4 w-4 animate-spin" />{/if}
        {invite ? "Enviar invitación" : "Crear usuario"}
      </Button>
    </div>
  </form>
</DialogContent>

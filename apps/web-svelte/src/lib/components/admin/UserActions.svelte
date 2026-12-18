<script lang="ts">
  import { DropdownMenu } from "bits-ui";
  import { KeyRound, Loader2, Mail, MoreHorizontal, Power, Shield, ShieldOff, Trash2 } from "@lucide/svelte";
  import { apiFetch } from "@finanzas/client/api/client";
  import Button from "#lib/components/ui/Button.svelte";
  import DropdownMenuContent from "#lib/components/ui/DropdownMenuContent.svelte";
  import DropdownMenuItem from "#lib/components/ui/DropdownMenuItem.svelte";
  import DropdownMenuLabel from "#lib/components/ui/DropdownMenuLabel.svelte";
  import DropdownMenuSeparator from "#lib/components/ui/DropdownMenuSeparator.svelte";
  import { alert, confirm } from "#lib/confirm.svelte.ts";
  import { useRefreshData } from "#lib/queries.ts";

  export type UserActionsData = {
    id: string;
    email: string;
    role: "USER" | "ADMIN";
    isActive: boolean;
    isSelf: boolean;
    isSystem: boolean;
    /** Invitado que aún no crea su contraseña */
    invitePending: boolean;
    /** Hay correo configurado */
    canEmail: boolean;
  };

  let { user }: { user: UserActionsData } = $props();

  const refreshData = useRefreshData();
  let pending = $state(false);
  const locked = $derived(user.isSelf || user.isSystem);

  async function call(action: string) {
    pending = true;
    await apiFetch(`/api/admin/users/${user.id}/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    pending = false;
    refreshData();
  }

  /** Manda un correo y avisa si salió o por qué no */
  async function sendEmail(action: "resend-invite" | "send-reset", sentTitle: string) {
    pending = true;
    const res = await apiFetch(`/api/admin/users/${user.id}/${action}`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    pending = false;
    alert(
      res.ok
        ? { title: sentTitle, description: `Se envió a ${user.email}.` }
        : { title: "No se pudo enviar", description: data.error || "Error al enviar" }
    );
  }

  async function onDelete() {
    const ok = await confirm({
      title: "¿Eliminar este usuario?",
      description:
        "Se borrarán el usuario y todos sus datos: cuentas, movimientos, suscripciones, wishlist y categorías. Esta acción no se puede deshacer.",
      confirmLabel: "Eliminar usuario",
      destructive: true,
    });
    if (ok) call("delete");
  }
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger>
    {#snippet child({ props })}
      <Button {...props} variant="ghost" size="icon" disabled={pending}>
        {#if pending}<Loader2 class="h-4 w-4 animate-spin" />{:else}<MoreHorizontal class="h-4 w-4" />{/if}
      </Button>
    {/snippet}
  </DropdownMenu.Trigger>
  <DropdownMenuContent align="end">
    <DropdownMenuLabel>Acciones</DropdownMenuLabel>
    <DropdownMenuItem onSelect={() => call("toggle-active")} disabled={locked}>
      <Power class="h-4 w-4" />
      {user.isActive ? "Desactivar" : "Activar"}
    </DropdownMenuItem>
    <DropdownMenuItem onSelect={() => call("toggle-role")} disabled={locked}>
      {#if user.role === "ADMIN"}
        <ShieldOff class="h-4 w-4" />
        Quitar admin
      {:else}
        <Shield class="h-4 w-4" />
        Hacer admin
      {/if}
    </DropdownMenuItem>
    {#if user.canEmail && !user.isSystem}
      <DropdownMenuSeparator />
      {#if user.invitePending}
        <DropdownMenuItem onSelect={() => sendEmail("resend-invite", "Invitación reenviada")}>
          <Mail class="h-4 w-4" />
          Reenviar invitación
        </DropdownMenuItem>
      {:else}
        <DropdownMenuItem onSelect={() => sendEmail("send-reset", "Enlace enviado")} disabled={!user.isActive}>
          <KeyRound class="h-4 w-4" />
          Enviar enlace para restablecer contraseña
        </DropdownMenuItem>
      {/if}
    {/if}
    <DropdownMenuSeparator />
    <DropdownMenuItem onSelect={onDelete} disabled={locked} class="text-destructive data-[highlighted]:text-destructive">
      <Trash2 class="h-4 w-4" />
      Eliminar
    </DropdownMenuItem>
  </DropdownMenuContent>
</DropdownMenu.Root>

<script lang="ts">
  import { Loader2 } from "@lucide/svelte";
  import { apiFetch } from "@finanzas/client/api/client";
  import Badge from "#lib/components/ui/Badge.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import Input from "#lib/components/ui/Input.svelte";
  import Label from "#lib/components/ui/Label.svelte";
  import { useRefreshData } from "#lib/queries.ts";

  let {
    initialName,
    initialEmail,
    role,
    isSystem,
  }: { initialName: string; initialEmail: string; role: "USER" | "ADMIN"; isSystem: boolean } = $props();

  const refreshData = useRefreshData();
  let pending = $state(false);
  let error = $state<string | null>(null);
  let success = $state(false);
  // svelte-ignore state_referenced_locally
  let name = $state(initialName);

  async function onsubmit(e: SubmitEvent) {
    e.preventDefault();
    error = null;
    success = false;
    if (!name.trim()) {
      error = "El nombre no puede estar vacío";
      return;
    }
    pending = true;
    const res = await apiFetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    pending = false;
    if (!res.ok) {
      const data = await res.json();
      error = data.error || "Error al actualizar";
      return;
    }
    success = true;
    refreshData();
  }
</script>

<form {onsubmit} class="space-y-4">
  <div class="grid gap-4 xl:grid-cols-2">
  <div class="space-y-2">
    <Label for="name">Nombre</Label>
    <Input
      id="name"
      bind:value={name}
      required
      maxlength={100}
      disabled={isSystem}
      readonly={isSystem}
      class={isSystem ? "bg-muted/30" : undefined}
    />
  </div>

  <div class="space-y-2">
    <Label for="email">Email</Label>
    <div class="flex items-center gap-2">
      <Input id="email" value={initialEmail} disabled readonly class="bg-muted/30" />
      <Badge variant="outline" class="shrink-0">{role === "ADMIN" ? "Admin" : "Usuario"}</Badge>
    </div>
    <p class="text-xs text-muted-foreground">
      {isSystem
        ? "El nombre y el email del administrador del sistema no se pueden modificar"
        : "El email no se puede modificar"}
    </p>
  </div>
  </div>

  {#if error}
    <div class="rounded-md bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">{error}</div>
  {/if}
  {#if success}
    <div class="rounded-md bg-success/10 border border-success/20 p-3 text-sm text-success">
      Perfil actualizado correctamente
    </div>
  {/if}

  {#if !isSystem}
    <Button type="submit" disabled={pending} class="max-sm:w-full">
      {#if pending}<Loader2 class="h-4 w-4 animate-spin" />{/if}
      Guardar cambios
    </Button>
  {/if}
</form>

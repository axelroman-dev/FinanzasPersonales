<script lang="ts">
  import type { Component } from "svelte";
  import { Dialog } from "bits-ui";
  import { Loader2 } from "@lucide/svelte";
  import { apiFetch } from "@finanzas/client/api/client";
  import Button from "#lib/components/ui/Button.svelte";
  import DialogContent from "#lib/components/ui/DialogContent.svelte";
  import Input from "#lib/components/ui/Input.svelte";
  import Label from "#lib/components/ui/Label.svelte";

  /** Acción irreversible: se confirma con la contraseña y escribiendo una palabra */
  let {
    title,
    description,
    buttonLabel,
    icon: Icon,
    endpoint,
    confirmation,
    onDone,
  }: {
    title: string;
    description: string;
    buttonLabel: string;
    icon: Component<{ class?: string }>;
    endpoint: string;
    confirmation: string;
    onDone: () => void;
  } = $props();

  let open = $state(false);
  let password = $state("");
  let typed = $state("");
  let error = $state<string | null>(null);
  let success = $state(false);
  let pending = $state(false);

  function onOpenChange(next: boolean) {
    open = next;
    if (!next) {
      password = "";
      typed = "";
      error = null;
    }
  }

  async function onsubmit(e: SubmitEvent) {
    e.preventDefault();
    error = null;
    pending = true;
    const res = await apiFetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password, confirmation: typed }),
    });
    pending = false;
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      error = data.error || "No se pudo completar la acción";
      return;
    }
    onOpenChange(false);
    success = true;
    onDone();
  }
</script>

<div class="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
  <div>
    <p class="text-[15px] font-medium">{title}</p>
    <p class="text-[13px] text-subtle">{description}</p>
    {#if success}<p class="text-sm text-success mt-1">Listo.</p>{/if}
  </div>
  <Dialog.Root {open} {onOpenChange}>
    <Dialog.Trigger>
      {#snippet child({ props })}
        <Button {...props} variant="outline" class="shrink-0 border-destructive/50 text-destructive hover:text-destructive">
          <Icon class="h-4 w-4" />
          {buttonLabel}
        </Button>
      {/snippet}
    </Dialog.Trigger>
    {#if open}
      <DialogContent>
        <div class="flex flex-col space-y-1.5 text-center sm:text-left">
          <Dialog.Title class="text-lg font-semibold leading-none tracking-tight">{title}</Dialog.Title>
          <Dialog.Description class="text-sm text-muted-foreground">
            {description} Esta acción no se puede deshacer; si quieres conservar una copia, exporta tus datos antes.
          </Dialog.Description>
        </div>
        <form {onsubmit} class="space-y-4">
          <div class="space-y-2">
            <Label for={`${endpoint}-password`}>Contraseña actual</Label>
            <Input
              id={`${endpoint}-password`}
              type="password"
              autocomplete="current-password"
              bind:value={password}
              required
            />
          </div>
          <div class="space-y-2">
            <Label for={`${endpoint}-confirm`}>Escribe <strong>{confirmation}</strong> para confirmar</Label>
            <Input id={`${endpoint}-confirm`} bind:value={typed} autocomplete="off" required />
          </div>
          {#if error}
            <div class="rounded-md bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">
              {error}
            </div>
          {/if}
          <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="outline" onclick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" variant="destructive" disabled={pending || !password || typed !== confirmation}>
              {#if pending}<Loader2 class="h-4 w-4 animate-spin" />{/if}
              {buttonLabel}
            </Button>
          </div>
        </form>
      </DialogContent>
    {/if}
  </Dialog.Root>
</div>

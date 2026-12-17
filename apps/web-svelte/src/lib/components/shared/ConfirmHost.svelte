<script lang="ts">
  import { Dialog } from "bits-ui";
  import { AlertTriangle, Info } from "@lucide/svelte";
  import { cn } from "@finanzas/client/utils";
  import Button from "#lib/components/ui/Button.svelte";
  import DialogContent from "#lib/components/ui/DialogContent.svelte";
  import Input from "#lib/components/ui/Input.svelte";
  import { confirmState, settle } from "#lib/confirm.svelte.ts";

  let typed = $state("");

  const request = $derived(confirmState.request);
  const destructive = $derived(request?.kind === "confirm" && !!request.destructive);
  const confirmText = $derived(request?.kind === "confirm" ? request.confirmText : undefined);
  // Sin distinguir mayúsculas ni espacios de más
  const typedOk = $derived(
    !confirmText || typed.trim().toLowerCase() === confirmText.trim().toLowerCase()
  );

  // Cada pregunta empieza sin texto escrito
  $effect(() => {
    void request;
    typed = "";
  });
</script>

<Dialog.Root
  open={confirmState.open}
  onOpenChange={(open) => {
    if (!open) settle(false);
  }}
>
  {#if request}
    {@const Icon = destructive ? AlertTriangle : Info}
    <DialogContent class="max-w-md">
      <div class="flex flex-row items-start gap-3 text-left">
        <div
          class={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
            destructive ? "bg-destructive/15 text-destructive" : "bg-primary/15 text-primary"
          )}
        >
          <Icon class="h-4 w-4" />
        </div>
        <div class="min-w-0 flex-1 space-y-1.5 pr-6">
          <Dialog.Title class="text-lg font-semibold leading-snug tracking-tight">{request.title}</Dialog.Title>
          {#if request.description}
            <Dialog.Description class="space-y-2 text-sm text-muted-foreground">
              {#snippet child({ props })}
                <div {...props}>
                  {#if typeof request.description === "string"}
                    <p>{request.description}</p>
                  {:else}
                    {@render request.description?.()}
                  {/if}
                </div>
              {/snippet}
            </Dialog.Description>
          {:else}
            <Dialog.Description class="sr-only">{request.title}</Dialog.Description>
          {/if}
        </div>
      </div>
      {#if confirmText}
        <form
          class="space-y-2"
          onsubmit={(e) => {
            e.preventDefault();
            if (typedOk) settle(true);
          }}
        >
          <label for="confirm-text" class="text-sm text-muted-foreground">
            Para confirmar, escribe <span class="font-semibold text-foreground">{confirmText}</span>
          </label>
          <!-- svelte-ignore a11y_autofocus -->
          <Input id="confirm-text" bind:value={typed} autocomplete="off" autofocus />
        </form>
      {/if}
      <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        {#if request.kind === "confirm"}
          <Button variant="outline" onclick={() => settle(false)}>{request.cancelLabel ?? "Cancelar"}</Button>
        {/if}
        <Button variant={destructive ? "destructive" : "default"} onclick={() => settle(true)} disabled={!typedOk}>
          {request.confirmLabel ?? (request.kind === "alert" ? "Entendido" : "Confirmar")}
        </Button>
      </div>
    </DialogContent>
  {/if}
</Dialog.Root>

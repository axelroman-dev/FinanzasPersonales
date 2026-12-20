<script lang="ts">
  import type { HTMLInputAttributes } from "svelte/elements";
  import { Eye, EyeOff } from "@lucide/svelte";
  import { cn } from "@finanzas/client/utils";
  import Input from "./Input.svelte";

  /** Campo de contraseña con un botón para verla mientras se escribe */
  let { value = $bindable(), class: className, ...rest }: Omit<HTMLInputAttributes, "type"> = $props();
  let visible = $state(false);
</script>

<div class="relative">
  <Input bind:value type={visible ? "text" : "password"} class={cn("pr-11", className)} {...rest} />
  <button
    type="button"
    onclick={() => (visible = !visible)}
    aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
    aria-pressed={visible}
    class="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-subtle hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
  >
    {#if visible}<EyeOff class="h-[18px] w-[18px]" />{:else}<Eye class="h-[18px] w-[18px]" />{/if}
  </button>
</div>

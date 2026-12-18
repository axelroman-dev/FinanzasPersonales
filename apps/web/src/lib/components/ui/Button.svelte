<script lang="ts">
  import type { HTMLButtonAttributes } from "svelte/elements";
  import { cn } from "@finanzas/client/utils";
  import { buttonVariants, type ButtonVariants } from "./button";

  let {
    variant,
    size,
    class: className,
    type = "button",
    children,
    ...rest
  }: HTMLButtonAttributes & ButtonVariants = $props();
</script>

<button {type} class={cn(buttonVariants({ variant, size }), className)} {...rest}>
  {@render children?.()}
</button>

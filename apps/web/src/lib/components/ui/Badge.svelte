<script lang="ts" module>
  import { cva, type VariantProps } from "class-variance-authority";

  export const badgeVariants = cva(
    "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
    {
      variants: {
        variant: {
          default: "border-transparent bg-primary text-primary-foreground",
          secondary: "border-transparent bg-secondary text-secondary-foreground",
          destructive: "border-transparent bg-destructive text-destructive-foreground",
          outline: "text-foreground",
          success: "border-transparent bg-success/15 text-success",
          warning: "border-transparent bg-warning/15 text-warning",
        },
      },
      defaultVariants: { variant: "default" },
    }
  );
</script>

<script lang="ts">
  import type { HTMLAttributes } from "svelte/elements";
  import { cn } from "@finanzas/client/utils";

  let {
    variant,
    class: className,
    children,
    ...rest
  }: HTMLAttributes<HTMLDivElement> & VariantProps<typeof badgeVariants> = $props();
</script>

<div class={cn(badgeVariants({ variant }), className)} {...rest}>{@render children?.()}</div>

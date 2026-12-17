<script lang="ts">
  import type { HTMLInputAttributes } from "svelte/elements";
  import { cn } from "@finanzas/client/utils";
  import { acceptsKey, normalizePasted, numberRules } from "@finanzas/client/number-input";

  /**
   * Campo de texto. Con type="number" aplica las mismas reglas que el Input de
   * apps/web: sin flechas, solo las teclas que valen y lo pegado limpio.
   */
  let {
    class: className,
    value = $bindable(),
    type,
    onkeydown,
    oninput,
    onpaste,
    ondrop,
    ...rest
  }: HTMLInputAttributes = $props();

  const rules = $derived(type === "number" ? numberRules({ step: rest.step, min: rest.min }) : null);
  let dotPending = false;
</script>

<input
  bind:value
  {type}
  inputmode={rules ? (rules.decimals ? "decimal" : "numeric") : undefined}
  class={cn(
    "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
    // Sin las flechas del navegador para subir/bajar el número
    rules &&
      "[appearance:textfield] [&::-webkit-inner-spin-button]:m-0 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:m-0 [&::-webkit-outer-spin-button]:appearance-none",
    className
  )}
  onkeydown={(e) => {
    if (rules && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key.length !== 1) {
        // Borrar o mover el cursor: el punto pendiente pudo desaparecer
        dotPending = false;
      } else if (!acceptsKey(e.key, e.currentTarget, rules, dotPending)) {
        e.preventDefault();
      } else if (e.key === ".") {
        dotPending = true;
      }
    }
    onkeydown?.(e);
  }}
  oninput={(e) => {
    // Ya se ve el punto, o el campo quedó vacío: nada pendiente
    const input = e.currentTarget;
    if (input.value.includes(".") || (input.value === "" && !input.validity.badInput)) {
      dotPending = false;
    }
    oninput?.(e);
  }}
  onpaste={(e) => {
    const text = e.clipboardData?.getData("text");
    if (rules && text !== undefined) {
      const number = normalizePasted(text);
      if (!rules.pattern.test(number)) {
        e.preventDefault();
      } else if (number !== text) {
        // Pegar la versión limpia en lugar del texto original
        e.preventDefault();
        document.execCommand("insertText", false, number);
      }
    }
    onpaste?.(e);
  }}
  ondrop={(e) => {
    const text = e.dataTransfer?.getData("text");
    if (rules && text !== undefined && !rules.pattern.test(normalizePasted(text))) {
      e.preventDefault();
    }
    ondrop?.(e);
  }}
  {...rest}
/>

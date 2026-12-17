import type { Snippet } from "svelte";

/**
 * Reemplazo de window.confirm / window.alert con el diálogo de la app (como
 * useConfirm de apps/web). Lo muestra ConfirmHost, montado en el layout raíz.
 * Uso: `if (!(await confirm({ title: "¿Eliminar?" }))) return;`
 */

export type ConfirmOptions = {
  title: string;
  /** Texto, o un snippet con la lista de detalles, bajo el título */
  description?: string | Snippet;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Acción irreversible: botón rojo e icono de advertencia */
  destructive?: boolean;
  /**
   * Texto que hay que escribir para habilitar el botón (p. ej. el nombre de
   * lo que se borra), para acciones graves que no deben salir de un clic
   */
  confirmText?: string;
};

export type AlertOptions = { title: string; description?: string | Snippet; confirmLabel?: string };

export type ConfirmRequest = (ConfirmOptions & { kind: "confirm" }) | (AlertOptions & { kind: "alert" });

export const confirmState = $state<{ request: ConfirmRequest | null; open: boolean }>({
  request: null,
  open: false,
});

let resolver: ((value: boolean) => void) | null = null;

function ask(request: ConfirmRequest): Promise<boolean> {
  // Si había una pregunta abierta, se toma como cancelada
  resolver?.(false);
  return new Promise((resolve) => {
    resolver = resolve;
    confirmState.request = request;
    confirmState.open = true;
  });
}

export function settle(value: boolean): void {
  resolver?.(value);
  resolver = null;
  confirmState.open = false;
}

/** Pregunta con Cancelar / Confirmar; resuelve true si el usuario acepta */
export function confirm(options: ConfirmOptions): Promise<boolean> {
  return ask({ ...options, kind: "confirm" });
}

/** Aviso con un solo botón; resuelve al cerrarlo */
export async function alert(options: AlertOptions): Promise<void> {
  await ask({ ...options, kind: "alert" });
}

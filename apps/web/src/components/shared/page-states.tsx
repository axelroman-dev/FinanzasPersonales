import { cn } from "@finanzas/client/utils";

/**
 * Estados de una página que lee de la API: cargando y error. `width` es el
 * ancho máximo de la página para que no brinque al llegar los datos.
 */
export function PageSkeleton({
  width = "max-w-7xl",
  cards = 3,
}: {
  width?: string;
  cards?: number;
}) {
  return (
    <div className={cn("p-4 sm:p-6 md:p-8 space-y-6 mx-auto", width)} aria-busy="true">
      <div className="h-9 w-40 rounded-md bg-muted animate-pulse" />
      <div className="space-y-3">
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} className="h-24 rounded-lg bg-muted animate-pulse" />
        ))}
      </div>
    </div>
  );
}

export function PageError({
  what,
  error,
  width = "max-w-7xl",
}: {
  /** Qué no se cargó, p. ej. "las cuentas" */
  what: string;
  error: Error;
  width?: string;
}) {
  return (
    <div className={cn("p-4 sm:p-6 md:p-8 mx-auto", width)}>
      <p className="text-sm text-red-400">
        No se pudieron cargar {what}: {error.message}
      </p>
    </div>
  );
}

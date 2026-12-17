import type { RatesInfo } from "@finanzas/shared/converter";
import { formatDate } from "@finanzas/client/utils";

/**
 * Nota bajo los totales cuando hay cuentas en monedas secundarias: de cuándo
 * es el tipo de cambio y qué monedas no se pudieron convertir. Recibe el
 * convertidor (se lee al renderizar, después de convertir) o lo que manda la
 * API (ver ratesInfo).
 */
export function RatesNotice({ rates }: { rates: RatesInfo }) {
  const missing = [...rates.missing];
  if (!rates.fetchedAt && missing.length === 0) return null;

  return (
    <p className="text-xs text-muted-foreground">
      Totales en {rates.base}
      {rates.fetchedAt && (
        <>
          {" "}al tipo de cambio de {rates.provider} del{" "}
          {formatDate(rates.fetchedAt)}
        </>
      )}
      .
      {missing.length > 0 && (
        <span className="text-amber-400">
          {" "}Sin tipo de cambio para {missing.join(", ")}: no se incluye en los totales.
        </span>
      )}
    </p>
  );
}

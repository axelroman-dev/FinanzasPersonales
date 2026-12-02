import { providerLabel } from "@/lib/rate-providers";

/**
 * Convertidor a la moneda principal. Es puro (sin DB ni red) para usarse
 * igual en el servidor y en el navegador; las tasas las consulta
 * src/lib/exchange-rates.ts.
 */

export type CachedRate = { quote: string; rate: number; fetchedAt: Date };

export type Converter = {
  base: string;
  /** Nombre del proveedor, para la nota bajo los totales */
  provider: string;
  /** Tasas con las que se armó, para mandarlo al navegador (ver toSnapshot) */
  rates: CachedRate[];
  /** Fecha de la tasa más antigua que se usó; null si no hubo conversiones */
  fetchedAt: Date | null;
  /** Monedas sin tasa: sus montos quedan fuera de los totales */
  missing: Set<string>;
  /** Convierte a la moneda principal; 0 (y la anota en missing) si no hay tasa */
  toBase(amount: number, currency: string): number;
  /** Cuántas `to` vale 1 `from`; null si falta alguna tasa */
  rate(from: string, to: string): number | null;
};

export function makeConverter(
  base: string,
  rates: CachedRate[],
  provider = providerLabel("ECB")
): Converter {
  const byQuote = new Map(rates.map((r) => [r.quote, r]));
  const converter: Converter = {
    base,
    provider,
    rates,
    fetchedAt: null,
    missing: new Set(),
    toBase(amount, currency) {
      if (currency === base) return amount;
      const row = byQuote.get(currency);
      if (!row) {
        converter.missing.add(currency);
        return 0;
      }
      if (!converter.fetchedAt || row.fetchedAt < converter.fetchedAt) {
        converter.fetchedAt = row.fetchedAt;
      }
      return amount / row.rate;
    },
    rate(from, to) {
      if (from === to) return 1;
      const perBase = (c: string) => (c === base ? 1 : byQuote.get(c)?.rate ?? null);
      const f = perBase(from);
      const t = perBase(to);
      return f && t ? t / f : null;
    },
  };
  return converter;
}

/** Lo que viaja en JSON para rearmar el convertidor en el cliente */
export type ConverterSnapshot = {
  base: string;
  provider: string;
  rates: { quote: string; rate: number; fetchedAt: string }[];
};

export function toSnapshot(converter: Converter): ConverterSnapshot {
  return {
    base: converter.base,
    provider: converter.provider,
    rates: converter.rates.map((r) => ({ ...r, fetchedAt: r.fetchedAt.toISOString() })),
  };
}

/** Convertidor nuevo (con `missing` y `fetchedAt` vacíos) a partir del JSON */
export function fromSnapshot(snapshot: ConverterSnapshot): Converter {
  return makeConverter(
    snapshot.base,
    snapshot.rates.map((r) => ({ ...r, fetchedAt: new Date(r.fetchedAt) })),
    snapshot.provider
  );
}

/**
 * Lo que muestra la nota bajo los totales (ver RatesNotice). Un Converter ya
 * cumple este tipo; ratesInfo() lo deja listo para JSON cuando los totales se
 * calculan en el servidor.
 */
export type RatesInfo = {
  base: string;
  provider: string;
  fetchedAt: Date | string | null;
  missing: Iterable<string>;
};

/** Para llamarse después de convertir: lee `fetchedAt` y `missing` */
export function ratesInfo(converter: Converter) {
  return {
    base: converter.base,
    provider: converter.provider,
    fetchedAt: converter.fetchedAt?.toISOString() ?? null,
    missing: [...converter.missing],
  } satisfies RatesInfo;
}

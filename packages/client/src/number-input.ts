/**
 * Reglas de los campos numéricos (type="number"), iguales en las dos
 * interfaces: qué teclas se aceptan y cómo se limpia lo que se pega.
 */

export type NumberRules = ReturnType<typeof numberRules>;

/**
 * Qué acepta un campo numérico además de dígitos: el punto solo si admite
 * decimales (step no entero) y el signo solo si admite negativos (sin min o
 * con min negativo). Así no se pueden escribir letras, "e", comas, etc.
 */
export function numberRules({ step, min }: { step?: number | string | null; min?: number | string | null }) {
  const decimals =
    step === "any" || (step !== undefined && step !== null && !Number.isInteger(Number(step)));
  const negatives = min === undefined || min === null || min === "" || Number(min) < 0;
  const pattern = new RegExp(
    `^${negatives ? "-?" : ""}\\d*${decimals ? "(\\.\\d*)?" : ""}$`,
  );
  return { decimals, negatives, pattern };
}

/** Si la tecla puede escribirse en el campo numérico tal como está */
export function acceptsKey(
  key: string,
  input: HTMLInputElement,
  { decimals, negatives }: ReturnType<typeof numberRules>,
  dotPending: boolean,
): boolean {
  if (/^\d$/.test(key)) return true;
  // badInput: hay texto que aún no es un número (p. ej. "-" a medias)
  const empty = input.value === "" && !input.validity.badInput;
  if (key === "-") return negatives && empty;
  // dotPending: Firefox reporta "12" mientras se escribe "12.", así que el
  // punto recién tecleado aún no aparece en el valor
  if (key === ".") {
    return (
      decimals &&
      !dotPending &&
      !input.value.includes(".") &&
      !input.validity.badInput
    );
  }
  return false;
}

/**
 * Texto pegado como número: sin espacios ni "$", y sin las comas de miles
 * ("$1,500.00" → "1500.00"). Otras comas se dejan, así "12,50" no se toma
 * por 1250 y se rechaza.
 */
export function normalizePasted(text: string): string {
  const clean = text.replace(/[\s$]/g, "");
  return /^-?\d{1,3}(,\d{3})+(\.\d*)?$/.test(clean)
    ? clean.replace(/,/g, "")
    : clean;
}

/**
 * Marcas «bonitas» de un eje numérico (10, 20, 25…), el mismo algoritmo que
 * usa recharts (getNiceTickValues de recharts-scale), para que las gráficas
 * se vean igual que en apps/web. Con números normales en lugar de decimal.js:
 * `fix` redondea los errores de coma flotante.
 */

const fix = (n: number) => Number(n.toPrecision(12));

function digitCount(value: number): number {
  return value === 0 ? 1 : Math.floor(Math.log10(Math.abs(value))) + 1;
}

function formatStep(roughStep: number, correction: number): number {
  if (roughStep <= 0) return 0;
  const digits = digitCount(roughStep);
  const digitValue = 10 ** digits;
  const ratio = roughStep / digitValue;
  const scale = digits !== 1 ? 0.05 : 0.1;
  return fix(fix((Math.ceil(fix(ratio / scale)) + correction) * scale) * digitValue);
}

function calculateStep(
  min: number,
  max: number,
  tickCount: number,
  correction = 0
): { step: number; tickMin: number; tickMax: number } {
  if (!Number.isFinite((max - min) / (tickCount - 1))) return { step: 0, tickMin: 0, tickMax: 0 };
  const step = formatStep((max - min) / (tickCount - 1), correction);
  // Si el 0 está dentro del intervalo, es una marca
  let middle: number;
  if (min <= 0 && max >= 0) middle = 0;
  else {
    middle = (min + max) / 2;
    middle = fix(middle - (middle % step));
  }
  let below = Math.ceil(fix((middle - min) / step));
  let up = Math.ceil(fix((max - middle) / step));
  const count = below + up + 1;
  if (count > tickCount) return calculateStep(min, max, tickCount, correction + 1);
  if (count < tickCount) {
    if (max > 0) up += tickCount - count;
    else below += tickCount - count;
  }
  return { step, tickMin: fix(middle - below * step), tickMax: fix(middle + up * step) };
}

/** Las marcas entre `min` y `max` (cinco por defecto, como recharts) */
export function niceTicks(min: number, max: number, tickCount = 5): number[] {
  const [lo, hi] = min > max ? [max, min] : [min, max];
  if (lo === hi) {
    // Un solo valor: marcas de 1 en 1 alrededor (para 0, de 0 a 4)
    const middleIndex = Math.floor((tickCount - 1) / 2);
    let middle = lo;
    if (!Number.isInteger(lo)) {
      if (Math.abs(lo) < 1) {
        const step = 10 ** (digitCount(lo) - 1);
        middle = fix(Math.floor(lo / step) * step);
        return Array.from({ length: tickCount }, (_, i) => fix(middle + (i - middleIndex) * step));
      }
      middle = Math.floor(lo);
    } else if (lo === 0) middle = middleIndex;
    return Array.from({ length: tickCount }, (_, i) => middle + (i - middleIndex));
  }
  const { step, tickMin, tickMax } = calculateStep(lo, hi, Math.max(tickCount, 2));
  const ticks: number[] = [];
  for (let n = tickMin, i = 0; n < tickMax + 0.1 * step && i < 100000; n = fix(n + step), i++) ticks.push(n);
  return ticks;
}

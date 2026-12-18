/**
 * Qué marcas de un eje se muestran sin encimarse, conservando la última
 * (interval «preserveEnd», el de recharts): el mismo cálculo que getTicksEnd
 * de recharts, para que las gráficas marquen igual que en apps/web. Como en
 * recharts, los límites son los del lienzo completo, no los del eje.
 */

export type AxisTick<T> = { value: T; coordinate: number };
export type ShownTick<T> = AxisTick<T> & { tickCoord: number };

function isVisible(sign: number, position: number, size: number, start: number, end: number): boolean {
  if (sign * position < sign * start || sign * position > sign * end) return false;
  return sign * (position - (sign * size) / 2 - start) >= 0 && sign * (position + (sign * size) / 2 - end) <= 0;
}

export function preserveEndTicks<T>(
  ticks: AxisTick<T>[],
  /** Ancho (eje horizontal) o alto (vertical) del texto de una marca */
  sizeOf: (tick: AxisTick<T>) => number,
  bounds: { start: number; end: number },
  minTickGap = 5
): ShownTick<T>[] {
  // El sentido en que crecen las coordenadas (en el eje Y, hacia arriba)
  const sign = ticks.length >= 2 ? Math.sign(ticks[1].coordinate - ticks[0].coordinate) || 1 : 1;
  const start = sign === 1 ? bounds.start : bounds.end;
  let end = sign === 1 ? bounds.end : bounds.start;
  const shown: ShownTick<T>[] = [];
  for (let i = ticks.length - 1; i >= 0; i--) {
    const tick = ticks[i];
    const size = sizeOf(tick);
    let tickCoord = tick.coordinate;
    if (i === ticks.length - 1) {
      // La última se recorre para que su texto quepa
      const gap = sign * (tick.coordinate + (sign * size) / 2 - end);
      if (gap > 0) tickCoord = tick.coordinate - gap * sign;
    }
    if (isVisible(sign, tickCoord, size, start, end)) {
      end = tickCoord - sign * (size / 2 + minTickGap);
      shown.unshift({ ...tick, tickCoord });
    }
  }
  return shown;
}

const sizeCache = new Map<string, { width: number; height: number }>();

/**
 * Tamaño de un texto de 12 px, medido como lo mide recharts: en un span
 * oculto dentro de <body> (con su fuente y su altura de línea).
 */
export function textSize(text: string, fontSize = 12): { width: number; height: number } {
  const key = `${fontSize}:${text}`;
  const cached = sizeCache.get(key);
  if (cached) return cached;
  const span = document.createElement("span");
  span.setAttribute("aria-hidden", "true");
  Object.assign(span.style, {
    position: "absolute",
    top: "-20000px",
    left: "0",
    padding: "0",
    margin: "0",
    border: "none",
    whiteSpace: "pre",
    fontSize: `${fontSize}px`,
  });
  span.textContent = text;
  document.body.appendChild(span);
  const rect = span.getBoundingClientRect();
  span.remove();
  const size = { width: rect.width, height: rect.height };
  sizeCache.set(key, size);
  return size;
}

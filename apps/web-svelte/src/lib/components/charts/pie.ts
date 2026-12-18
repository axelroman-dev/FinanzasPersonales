/**
 * Geometría de la dona, copiada de recharts 2 (Pie y Sector) para que se vea
 * igual que en apps/web: ángulos en grados, 0 a la derecha y en sentido
 * antihorario, y un giro completo se queda en 359.999° para que el arco SVG
 * no degenere.
 */
const RADIAN = Math.PI / 180;

export function polarToCartesian(cx: number, cy: number, radius: number, angle: number) {
  return { x: cx + Math.cos(-RADIAN * angle) * radius, y: cy + Math.sin(-RADIAN * angle) * radius };
}

export function deltaAngle(startAngle: number, endAngle: number): number {
  const sign = Math.sign(endAngle - startAngle);
  return sign * Math.min(Math.abs(endAngle - startAngle), 359.999);
}

export type SectorAngles = { startAngle: number; endAngle: number; midAngle: number };

/** Ángulos de cada rebanada, proporcionales a su valor (sin separación ni mínimo) */
export function pieAngles(values: number[], startAngle: number, endAngle: number): SectorAngles[] {
  const delta = deltaAngle(startAngle, endAngle);
  const sign = Math.sign(delta);
  const sum = values.reduce((s, v) => s + v, 0);
  const out: SectorAngles[] = [];
  let prev = startAngle;
  for (const v of values) {
    const percent = sum === 0 ? 0 : v / sum;
    const end = prev + sign * percent * Math.abs(delta);
    out.push({ startAngle: prev, endAngle: end, midAngle: (prev + end) / 2 });
    prev = end;
  }
  return out;
}

/** El `d` de un sector de anillo, como getSectorPath de recharts */
export function sectorPath(
  cx: number,
  cy: number,
  innerRadius: number,
  outerRadius: number,
  startAngle: number,
  endAngle: number
): string {
  const angle = deltaAngle(startAngle, endAngle);
  const tempEnd = startAngle + angle;
  const large = +(Math.abs(angle) > 180);
  const os = polarToCartesian(cx, cy, outerRadius, startAngle);
  const oe = polarToCartesian(cx, cy, outerRadius, tempEnd);
  let path = `M ${os.x},${os.y} A ${outerRadius},${outerRadius},0,${large},${+(startAngle > tempEnd)},${oe.x},${oe.y}`;
  if (innerRadius > 0) {
    const is = polarToCartesian(cx, cy, innerRadius, startAngle);
    const ie = polarToCartesian(cx, cy, innerRadius, tempEnd);
    path += ` L ${ie.x},${ie.y} A ${innerRadius},${innerRadius},0,${large},${+(startAngle <= tempEnd)},${is.x},${is.y} Z`;
  } else {
    path += ` L ${cx},${cy} Z`;
  }
  return path;
}

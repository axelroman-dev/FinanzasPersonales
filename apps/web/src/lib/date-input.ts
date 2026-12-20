import { pad } from "./dates";

/**
 * Fechas escritas a mano en los selectores (escritorio). Se lee día/mes/año,
 * como se escribe en México, y se perdona lo que falta: sin año es el actual
 * y sin mes, el mes actual.
 */

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export const formatDayInput = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
export const formatDateTimeInput = (d: Date) => `${formatDayInput(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Sin acentos ni mayúsculas, con los espacios juntos */
function normalize(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

/** La fecha si existe de verdad (31/02 no) */
function makeDay(year: number, month: number, day: number): Date | null {
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day ? d : null;
}

const fullYear = (y: string | undefined, now: Date) =>
  y === undefined ? now.getFullYear() : y.length === 2 ? 2000 + Number(y) : Number(y);

function parseDate(text: string, now: Date): Date | null {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const shift = (days: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + days);
  if (text === "hoy") return today;
  if (text === "ayer") return shift(-1);
  if (text === "anteayer" || text === "antier") return shift(-2);
  if (text === "manana") return shift(1);

  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text);
  if (m) return makeDay(Number(m[1]), Number(m[2]), Number(m[3]));

  m = /^(\d{1,2})(?:[-/.](\d{1,2})(?:[-/.](\d{2}|\d{4}))?)?$/.exec(text);
  if (m) return makeDay(fullYear(m[3], now), m[2] ? Number(m[2]) : now.getMonth() + 1, Number(m[1]));

  // «20 dic», «20 de diciembre de 2026», «20 sept 26»
  m = /^(\d{1,2}) (?:de )?([a-z]{3,})\.?(?: (?:de )?(\d{2}|\d{4}))?$/.exec(text);
  if (m) {
    const month = MONTHS.findIndex((name) => m![2].startsWith(name));
    return month < 0 ? null : makeDay(fullYear(m[3], now), month + 1, Number(m[1]));
  }
  return null;
}

/** Texto → día (a medianoche), o null si no se entiende */
export function parseDayInput(text: string, now = new Date()): Date | null {
  return parseDate(normalize(text), now);
}

/**
 * Texto → fecha y hora, o null si no se entiende. La hora va al final y lleva
 * «:» o am/pm («14:35», «2:35 pm», «9am»). Sin hora se queda la de `current`;
 * solo con hora, el día de `current`.
 */
export function parseDateTimeInput(text: string, current: Date, now = new Date()): Date | null {
  const t = normalize(text).replace(/\b([ap])\.? ?m\.?$/, "$1m");
  const m = /(?:^|[ ,])(\d{1,2})(?::(\d{2}))? ?(am|pm)$|(?:^|[ ,])(\d{1,2}):(\d{2})$/.exec(t);
  let hours = current.getHours();
  let minutes = current.getMinutes();
  let datePart = t;
  if (m) {
    const [h, min, ampm] =
      m[4] !== undefined ? [Number(m[4]), Number(m[5]), undefined] : [Number(m[1]), Number(m[2] ?? 0), m[3]];
    if (min > 59 || (ampm ? h < 1 || h > 12 : h > 23)) return null;
    hours = ampm ? (h % 12) + (ampm === "pm" ? 12 : 0) : h;
    minutes = min;
    datePart = t.slice(0, m.index).replace(/[ ,]+$/, "");
  }
  const day = datePart === "" && m ? current : parseDate(datePart, now);
  return day ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes) : null;
}

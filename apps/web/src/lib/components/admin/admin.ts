/** Tamaño legible: 1.2 GB, 830 KB */
export function formatBytes(bytes: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit++;
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1;
  return `${value.toFixed(digits).replace(/\.0$/, "")} ${units[unit]}`;
}

/** «Ahora», «hace 3 h», «Ayer» o la fecha corta: cuándo entró por última vez */
export function lastAccessLabel(
  iso: string | null,
  now: Date,
  shortDate: (d: Date) => string,
): string {
  if (!iso) return "—";
  const at = new Date(iso);
  const minutes = Math.floor((now.getTime() - at.getTime()) / 60_000);
  if (minutes < 15) return "Ahora";
  if (minutes < 60) return `hace ${minutes} min`;
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  );
  if (at >= startOfToday) return `hace ${Math.floor(minutes / 60)} h`;
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);
  if (at >= startOfYesterday) return "Ayer";
  return shortDate(at);
}

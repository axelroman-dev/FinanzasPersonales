/**
 * Aviso de nueva versión: compara la versión instalada (package.json, fijada
 * al compilar) con el tag X.Y.Z más alto publicado en GitHub Container
 * Registry. El resultado se guarda en memoria y se refresca en segundo plano,
 * así el layout no espera al registro en cada request. Se desactiva con
 * UPDATE_CHECK=false.
 */

// La imagen es pública, pero el registro pide un token anónimo para leer
const REPOSITORY = "axelroman-dev/finanzas-personales";
const TOKEN_URL = `https://ghcr.io/token?scope=repository:${REPOSITORY}:pull`;
const TAGS_URL = `https://ghcr.io/v2/${REPOSITORY}/tags/list?n=1000`;
const MAX_TAG_PAGES = 10;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const RETRY_AFTER_FAILURE_MS = 30 * 60 * 1000;
const FETCH_TIMEOUT_MS = 5000;
// La primera consulta tras arrancar espera poco; si tarda más, el aviso sale
// en la siguiente carga
const FIRST_WAIT_MS = 1500;

export type UpdateInfo = { current: string; latest: string };

type Version = [number, number, number];

/** "1.2.3" → [1, 2, 3]; null si no es una versión completa */
export function parseVersion(value: string): Version | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(value.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

export function compareVersions(a: Version, b: Version): number {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/** Versión más alta entre los tags (ignora latest, 0.18, etc.) */
export function latestVersionFromTags(json: unknown): string | null {
  const tags = (json as { tags?: unknown } | null)?.tags;
  if (!Array.isArray(tags)) return null;
  let best: Version | null = null;
  for (const name of tags) {
    const v = typeof name === "string" ? parseVersion(name) : null;
    if (v && (!best || compareVersions(v, best) > 0)) best = v;
  }
  return best ? best.join(".") : null;
}

/** URL de la página siguiente según el header Link del registro; null si no hay */
export function nextPageUrl(link: string | null): string | null {
  const path = link && /<([^>]+)>;\s*rel="next"/.exec(link)?.[1];
  // Solo rutas del propio registro
  return path && path.startsWith("/v2/") ? `https://ghcr.io${path}` : null;
}

/** Hay actualización si latest es estrictamente mayor que current */
export function isNewer(latest: string, current: string): boolean {
  const l = parseVersion(latest);
  const c = parseVersion(current);
  return !!l && !!c && compareVersions(l, c) > 0;
}

let cachedLatest: string | null = null;
let nextCheckAt = 0;
let inFlight: Promise<void> | null = null;

async function refresh(): Promise<void> {
  try {
    const auth = await fetch(TOKEN_URL, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!auth.ok) throw new Error(`ghcr.io respondió ${auth.status} al pedir el token`);
    const { token } = (await auth.json()) as { token?: string };
    if (!token) throw new Error("ghcr.io no devolvió un token");
    // Viene en páginas (de la más vieja a la más nueva): seguirlas todas
    const tags: unknown[] = [];
    let url: string | null = TAGS_URL;
    for (let page = 0; url && page < MAX_TAG_PAGES; page++) {
      const res: Response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`ghcr.io respondió ${res.status}`);
      const body = (await res.json()) as { tags?: unknown };
      if (Array.isArray(body.tags)) tags.push(...body.tags);
      url = nextPageUrl(res.headers.get("link"));
    }
    const latest = latestVersionFromTags({ tags });
    if (!latest) throw new Error("ghcr.io no devolvió versiones");
    cachedLatest = latest;
    nextCheckAt = Date.now() + CHECK_INTERVAL_MS;
  } catch (err) {
    console.warn("[update-check] No se pudo consultar la última versión:", err);
    nextCheckAt = Date.now() + RETRY_AFTER_FAILURE_MS;
  } finally {
    inFlight = null;
  }
}

/** Versión nueva disponible, o null si está al día o no se pudo saber */
export async function getAvailableUpdate(): Promise<UpdateInfo | null> {
  const current = process.env.NEXT_PUBLIC_APP_VERSION;
  if (!current || process.env.UPDATE_CHECK === "false") return null;

  if (Date.now() >= nextCheckAt && !inFlight) {
    inFlight = refresh();
    if (cachedLatest === null) {
      await Promise.race([
        inFlight,
        new Promise((resolve) => setTimeout(resolve, FIRST_WAIT_MS)),
      ]);
    }
  }

  return cachedLatest && isNewer(cachedLatest, current)
    ? { current, latest: cachedLatest }
    : null;
}

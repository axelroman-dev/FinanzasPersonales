/**
 * Variables con nombre nuevo. Los de la época de Next (NEXTAUTH_*) se siguen
 * aceptando para que un .env viejo no deje de funcionar; al arrancar se
 * avisa que conviene cambiarlos (ver legacyEnvNames).
 */
type Env = Record<string, string | undefined>;

/** Secreto que firma los tokens de sesión y los códigos de registro */
export function authSecret(env: Env = process.env): string | undefined {
  return env.AUTH_SECRET || env.NEXTAUTH_SECRET || undefined;
}

/** URL pública de la app, para los enlaces de los correos */
export function appUrl(env: Env = process.env): string {
  return (env.APP_URL || env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/+$/, "");
}

/** Los nombres viejos en uso, con el nuevo que les corresponde */
export function legacyEnvNames(env: Env = process.env): [string, string][] {
  const renamed: [string, string][] = [
    ["NEXTAUTH_SECRET", "AUTH_SECRET"],
    ["NEXTAUTH_URL", "APP_URL"],
  ];
  return renamed.filter(([old, now]) => env[old] && !env[now]);
}

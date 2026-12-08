import { signIn, signOut } from "next-auth/react";
import { setApiBase, setAuthAdapter } from "@/lib/api/client";
import { createTokenAuth, type TokenAuth } from "@/lib/api/token-auth";
import { keyringStorage } from "@/lib/native/token-storage";
import { getServerUrl, saveServerUrl } from "@/lib/native/server";
import { IS_NATIVE } from "@/lib/platform";

/**
 * Iniciar y cerrar sesión igual en los dos destinos: en la web con la cookie
 * de NextAuth y en las apps nativas con tokens (ver lib/api/token-auth).
 */

const LOGIN_PATH = "/login";

let nativeAuth: TokenAuth | null = null;
if (IS_NATIVE && typeof window !== "undefined") {
  const server = () => getServerUrl() ?? "";
  setApiBase(server);
  nativeAuth = createTokenAuth({
    baseUrl: server,
    storage: keyringStorage(),
    // Carga completa a propósito: descarta todo lo guardado de la sesión
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    onSessionLost: () => window.location.assign(LOGIN_PATH),
  });
  setAuthAdapter(nativeAuth);
}

export type SignInResult = { ok: true } | { ok: false; error: string };

export async function signInWithPassword(email: string, password: string): Promise<SignInResult> {
  if (nativeAuth) return nativeAuth.login(email, password);
  const res = await signIn("credentials", { email, password, redirect: false });
  return res?.error
    ? { ok: false, error: "Credenciales inválidas o cuenta desactivada" }
    : { ok: true };
}

/** Cierra la sesión y lleva al login; `query` p. ej. "?reset=1" */
export async function signOutToLogin(query = ""): Promise<void> {
  if (nativeAuth) {
    await nativeAuth.logout();
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`${LOGIN_PATH}${query}`);
    return;
  }
  await signOut({ callbackUrl: `${LOGIN_PATH}${query}` });
}

/**
 * App nativa: conectarse a otro servidor. Cierra antes la sesión del actual
 * (sus tokens no valen en el nuevo) y la anula allá si responde.
 */
export async function changeServer(url: string): Promise<void> {
  if (nativeAuth) await nativeAuth.logout();
  saveServerUrl(url);
}

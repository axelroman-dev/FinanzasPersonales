/**
 * «Recordar mi correo» del login: el correo (nunca la contraseña) se guarda en
 * el almacenamiento local de este navegador o de la app nativa. Cerrar sesión
 * no lo borra; se borra al entrar con la casilla desmarcada.
 */

const STORAGE_KEY = "finanzas.remembered-email";

export function getRememberedEmail(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    // Sin localStorage (modo privado estricto, almacenamiento lleno…)
    return null;
  }
}

/** Tras entrar: guarda el correo si se pidió recordarlo, si no lo olvida */
export function updateRememberedEmail(email: string, remember: boolean): void {
  try {
    if (remember) window.localStorage.setItem(STORAGE_KEY, email.trim());
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // No poder recordarlo no impide entrar
  }
}

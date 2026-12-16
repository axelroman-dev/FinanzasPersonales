/**
 * Sesión de la web con tokens (ver src/server/routes/token.ts): el access
 * token vive en memoria y el refresh token en una cookie httpOnly que solo
 * viaja a /api/token. Lo comparten el servidor y el cliente.
 */

/** Cookie del refresh token de la web */
export const REFRESH_COOKIE = "finanzas_refresh";

/** Ruta de la cookie: solo la reciben el login, la renovación y el cierre de sesión */
export const REFRESH_COOKIE_PATH = "/api/token";

/**
 * Encabezado con el que la web pide usar la cookie en /api/token. Sin él, las
 * rutas siguen el contrato de las apps (el refresh token en el cuerpo). Es
 * además la defensa contra CSRF: un encabezado propio obliga a un preflight
 * desde otro origen, y CORS no lo permite.
 */
export const WEB_SESSION_HEADER = "X-Web-Session";

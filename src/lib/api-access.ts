/**
 * Qué rutas de /api se llaman sin sesión y cuáles se permiten mientras el
 * usuario debe cambiar su contraseña. Las comparten src/proxy.ts y el
 * middleware de Hono (src/server/middleware/api-gate.ts).
 */

function matches(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

const PUBLIC_API = [
  // Sesión web de NextAuth
  "/api/auth",
  // Login y renovación de las apps nativas
  "/api/token",
  // Registro y su verificación por código
  "/api/register",
  // Recuperar contraseña y aceptar invitación
  "/api/password",
  "/api/invite",
  "/api/public",
];

export function isPublicApiPath(path: string): boolean {
  return PUBLIC_API.some((p) => matches(path, p));
}

// APIs que el usuario puede llamar incluso si debe cambiar contraseña
// (porque son justamente para eso: cambiar contraseña, actualizar perfil)
const ALLOWED_DURING_PASSWORD_CHANGE = [
  "/api/profile",
  // El cliente necesita saber quién es (y que debe cambiar la contraseña)
  "/api/me",
];

export function isAllowedDuringPasswordChange(path: string): boolean {
  return ALLOWED_DURING_PASSWORD_CHANGE.some((p) => matches(path, p));
}

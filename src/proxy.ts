import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { bearerToken, verifyAccessToken } from "@/lib/access-token";
import { allowedOrigins, corsHeaders } from "@/lib/cors";

const PUBLIC_PATHS = ["/login", "/register", "/forgot-password", "/reset-password", "/invite"];
const CHANGE_PASSWORD_PATH = "/change-password";
// Cierra la sesión de usuarios desactivados/eliminados (ver lib/auth.ts)
const SESSION_EXPIRED_PATH = "/session-expired";

// APIs que el usuario puede llamar incluso si debe cambiar contraseña
// (porque son justamente para eso: cambiar contraseña, actualizar perfil)
const ALLOWED_DURING_PASSWORD_CHANGE = [
  "/api/profile/password",
  "/api/profile",
  // El cliente necesita saber quién es (y que debe cambiar la contraseña)
  "/api/me",
];

export default auth(async (req) => {
  const path = req.nextUrl.pathname;
  if (!path.startsWith("/api/")) return pageRules(req);

  // CORS para las apps nativas (ver lib/cors): el preflight se responde aquí
  const cors = corsHeaders(req.headers.get("origin"), allowedOrigins());
  if (req.method === "OPTIONS" && cors) {
    return new NextResponse(null, { status: 204, headers: cors });
  }
  const res = await apiRules(req);
  if (cors) for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
  return res;
});

type ProxyRequest = Parameters<Parameters<typeof auth>[0]>[0];

function isAllowedDuringChange(path: string): boolean {
  return ALLOWED_DURING_PASSWORD_CHANGE.some((p) => path === p || path.startsWith(`${p}/`));
}

/**
 * La API responde con JSON en vez de redirigir: un fetch (o la app de Tauri)
 * no sabe qué hacer con la página de login. Cada endpoint vuelve a revisar la
 * sesión contra la DB (ver getCurrentUser); aquí solo se filtra.
 */
async function apiRules(req: ProxyRequest): Promise<NextResponse> {
  const path = req.nextUrl.pathname;
  const isPublic =
    path.startsWith("/api/auth") ||
    // Login y renovación de las apps nativas
    path === "/api/token" ||
    path.startsWith("/api/token/") ||
    // Registro y su verificación por código
    path === "/api/register" ||
    path.startsWith("/api/register/") ||
    // Recuperar contraseña y aceptar invitación
    path.startsWith("/api/password/") ||
    path.startsWith("/api/invite/") ||
    path.startsWith("/api/public/");
  if (isPublic) return NextResponse.next();

  // Apps nativas: token Bearer. Web: cookie de NextAuth
  const token = bearerToken(req.headers);
  const claims = token ? await verifyAccessToken(token) : null;
  if (token && !claims) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const isLoggedIn = !!claims || !!req.auth;
  const mustChange = claims
    ? claims.mustChangePassword
    : (req.auth?.user?.mustChangePassword ?? false);

  if (!isLoggedIn) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (mustChange && !isAllowedDuringChange(path)) {
    return NextResponse.json(
      { error: "Debes cambiar tu contraseña", code: "MUST_CHANGE_PASSWORD" },
      { status: 403 }
    );
  }
  return NextResponse.next();
}

/** Páginas de la web: redirecciones según la cookie de sesión */
function pageRules(req: ProxyRequest): NextResponse {
  const { nextUrl } = req;
  const isLoggedIn = !!req.auth;
  const path = nextUrl.pathname;

  const isPublicPath = PUBLIC_PATHS.some(
    (p) => path === p || path.startsWith(`${p}/`)
  );
  const isChangePasswordPath =
    path === CHANGE_PASSWORD_PATH ||
    path.startsWith(`${CHANGE_PASSWORD_PATH}/`);
  const isSessionExpiredPath = path === SESSION_EXPIRED_PATH;
  const isStaticAsset =
    path.startsWith("/_next") ||
    path.startsWith("/favicon") ||
    // Iconos de src/app (icon.svg, apple-icon.png): se piden también sin sesión
    path === "/icon.svg" ||
    path === "/apple-icon.png" ||
    path === "/robots.txt";

  if (isSessionExpiredPath || isStaticAsset) {
    return NextResponse.next();
  }

  // 1. No logueado: solo login/register
  if (!isLoggedIn && !isPublicPath) {
    const url = nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("callbackUrl", path);
    return NextResponse.redirect(url);
  }

  // 2. Logueado en login/register: redirigir al home (o a change-password si aplica)
  if (isLoggedIn && isPublicPath) {
    const mustChange = req.auth?.user?.mustChangePassword ?? false;
    const url = nextUrl.clone();
    url.pathname = mustChange ? CHANGE_PASSWORD_PATH : "/";
    return NextResponse.redirect(url);
  }

  // 3. Logueado con mustChangePassword: forzar /change-password
  const mustChange = req.auth?.user?.mustChangePassword ?? false;
  if (isLoggedIn && mustChange && !isChangePasswordPath) {
    const url = nextUrl.clone();
    url.pathname = CHANGE_PASSWORD_PATH;
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

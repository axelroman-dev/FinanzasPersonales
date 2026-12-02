import { auth } from "@/auth";
import { NextResponse } from "next/server";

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

export default auth((req) => {
  const { nextUrl } = req;
  const isLoggedIn = !!req.auth;
  const path = nextUrl.pathname;

  const isPublicPath = PUBLIC_PATHS.some(
    (p) => path === p || path.startsWith(`${p}/`)
  );
  const isChangePasswordPath =
    path === CHANGE_PASSWORD_PATH ||
    path.startsWith(`${CHANGE_PASSWORD_PATH}/`);
  const isApiAuthPath = path.startsWith("/api/auth");
  // Registro y su verificación por código: se usan sin sesión
  const isApiRegisterPath = path === "/api/register" || path.startsWith("/api/register/");
  // Recuperar contraseña y aceptar invitación: se usan sin sesión
  const isApiPasswordPath = path.startsWith("/api/password/") || path.startsWith("/api/invite/");
  const isSessionExpiredPath = path === SESSION_EXPIRED_PATH;
  const isAllowedDuringChange = ALLOWED_DURING_PASSWORD_CHANGE.some(
    (p) => path === p || path.startsWith(`${p}/`)
  );
  const isStaticAsset =
    path.startsWith("/_next") ||
    path.startsWith("/favicon") ||
    // Iconos de src/app (icon.svg, apple-icon.png): se piden también sin sesión
    path === "/icon.svg" ||
    path === "/apple-icon.png" ||
    path === "/robots.txt";

  if (
    isApiAuthPath ||
    isApiRegisterPath ||
    isApiPasswordPath ||
    isSessionExpiredPath ||
    isAllowedDuringChange ||
    isStaticAsset
  ) {
    return NextResponse.next();
  }

  // La API responde con JSON en vez de redirigir: un fetch (o la app de
  // Tauri) no sabe qué hacer con la página de login
  if (path.startsWith("/api/")) {
    if (!isLoggedIn) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (req.auth?.user?.mustChangePassword) {
      return NextResponse.json(
        { error: "Debes cambiar tu contraseña", code: "MUST_CHANGE_PASSWORD" },
        { status: 403 }
      );
    }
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
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
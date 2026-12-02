import { NextResponse } from "next/server";
import { getCurrentUser, type SessionUser } from "@/lib/auth";

/** Lanzarla dentro de un handler responde 403 */
class ForbiddenError extends Error {}

/**
 * Envuelve un GET de la API que necesita sesión. A diferencia de
 * requireUser(), que redirige (sirve para páginas), aquí la falta de sesión
 * responde 401 en JSON: así lo entiende cualquier cliente (web, Tauri).
 */
export async function withUser(
  handler: (user: SessionUser) => Promise<unknown>
): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    return NextResponse.json(await handler(user));
  } catch (error) {
    if (error instanceof ForbiddenError) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    console.error("API error:", error);
    return NextResponse.json({ error: "Error del servidor" }, { status: 500 });
  }
}

/** Como withUser, pero solo para administradores (403 para los demás) */
export async function withAdmin(
  handler: (admin: SessionUser) => Promise<unknown>
): Promise<NextResponse> {
  return withUser(async (user) => {
    if (user.role !== "ADMIN") throw new ForbiddenError();
    return handler(user);
  });
}

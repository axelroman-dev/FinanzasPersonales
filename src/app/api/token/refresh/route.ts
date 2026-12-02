import { NextResponse } from "next/server";
import { z } from "zod";
import { rotateRefreshToken } from "@/lib/refresh-tokens";

const schema = z.object({ refreshToken: z.string().min(1).max(200) });

/** Cambia un refresh token por un par nuevo; el anterior deja de valer */
export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  const result = await rotateRefreshToken(parsed.data.refreshToken, req.headers.get("user-agent"));
  if (!result.ok) {
    // Sin detalles: el cliente solo necesita saber que debe volver a iniciar sesión
    return NextResponse.json({ error: "Sesión vencida" }, { status: 401 });
  }
  return NextResponse.json(result.pair);
}

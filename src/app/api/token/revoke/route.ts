import { NextResponse } from "next/server";
import { z } from "zod";
import { revokeRefreshToken } from "@/lib/refresh-tokens";

const schema = z.object({ refreshToken: z.string().min(1).max(200) });

/** Cierre de sesión de una app nativa. Responde igual exista o no el token */
export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  await revokeRefreshToken(parsed.data.refreshToken);
  return NextResponse.json({ ok: true });
}

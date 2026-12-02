import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { consumeAuthToken, findValidAuthToken } from "@/lib/auth-tokens";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

const schema = z.object({
  token: z.string().min(1),
  password: z.string().min(8).max(100),
});

const perIp = createRateLimiter(20, 60 * 60 * 1000);

/** GET ?token=… — datos de la invitación para el formulario (404 si no vale) */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const found = await findValidAuthToken(token, "INVITE");
  if (!found || !found.user.isActive) {
    return NextResponse.json({ error: "Invitación no válida" }, { status: 404 });
  }
  return NextResponse.json({ name: found.user.name, email: found.user.email });
}

/** POST /api/invite/accept — el invitado crea su contraseña y activa la cuenta */
export async function POST(req: Request) {
  if (!perIp.take(clientIp(req))) {
    return NextResponse.json(
      { error: "Demasiadas solicitudes. Intenta de nuevo más tarde." },
      { status: 429 }
    );
  }
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "La contraseña debe tener al menos 8 caracteres" },
      { status: 400 }
    );
  }

  const userId = await consumeAuthToken(parsed.data.token, "INVITE");
  if (!userId) {
    return NextResponse.json(
      { error: "La invitación no es válida o ya venció. Pide al administrador que te la reenvíe." },
      { status: 400 }
    );
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash: await bcrypt.hash(parsed.data.password, 10),
      mustChangePassword: false,
      passwordChangedAt: new Date(),
    },
    select: { email: true },
  });

  // El email va de vuelta para iniciar sesión justo después
  return NextResponse.json({ ok: true, email: user.email });
}

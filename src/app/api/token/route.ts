import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyCredentials } from "@/lib/credentials";
import { startTokenSession } from "@/lib/refresh-tokens";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

/**
 * Inicio de sesión de las apps nativas (Tauri): correo y contraseña a cambio
 * de un access token y un refresh token. La web sigue con la cookie de
 * NextAuth.
 */

const schema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

// Por IP y correo: frena a quien prueba contraseñas sin bloquear a toda una red
const limiter = createRateLimiter(10, 15 * 60 * 1000);

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  }
  const { email, password } = parsed.data;
  if (!limiter.take(`${clientIp(req)}:${email.toLowerCase()}`)) {
    return NextResponse.json(
      { error: "Demasiados intentos. Espera unos minutos." },
      { status: 429 }
    );
  }

  const result = await verifyCredentials(email, password);
  if (!result.ok) {
    return NextResponse.json(
      {
        error:
          result.reason === "inactive" ? "Cuenta desactivada" : "Credenciales inválidas",
      },
      { status: 401 }
    );
  }
  const pair = await startTokenSession(result.user, req.headers.get("user-agent"));
  return NextResponse.json(pair);
}

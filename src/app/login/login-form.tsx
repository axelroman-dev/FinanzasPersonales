"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { signInWithPassword } from "@/lib/session";
import { getRememberedEmail, updateRememberedEmail } from "@/lib/remembered-email";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Link from "next/link";

// El correo guardado solo cambia al entrar, y entonces se sale del login
const noSubscribe = () => () => {};

export function LoginForm({
  callbackUrl,
  error,
  allowRegistration,
  canResetPassword,
}: {
  callbackUrl?: string;
  error?: string;
  allowRegistration: boolean;
  /** Hay correo configurado: se puede recuperar la contraseña */
  canResetPassword: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  // En el HTML prerenderizado no hay localStorage: null hasta hidratar
  const remembered = useSyncExternalStore(noSubscribe, getRememberedEmail, () => null);
  const [isPending, setIsPending] = useState(false);
  const [formError, setFormError] = useState<string | null>(
    error === "CredentialsSignin"
      ? "Credenciales inválidas"
      : error === "inactive"
        ? "Tu sesión se cerró porque la cuenta fue desactivada o eliminada"
        : null
  );

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsPending(true);
    setFormError(null);

    const data = new FormData(e.currentTarget);
    const email = data.get("email") as string;
    const password = data.get("password") as string;
    const remember = data.get("remember") === "on";

    const res = await signInWithPassword(email, password);
    if (!res.ok) {
      setFormError(res.error);
      setIsPending(false);
      return;
    }
    updateRememberedEmail(email, remember);
    // Nada de lo guardado antes de entrar sirve (p. ej. /api/me en 401)
    queryClient.clear();
    router.push(safeCallback(callbackUrl));
    router.refresh();
  }

  return (
    // key: al hidratar llega el correo guardado y los campos se montan de
    // nuevo con él (defaultValue y autoFocus solo cuentan al montar)
    <form key={remembered ?? ""} onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="tu@email.com"
          defaultValue={remembered ?? undefined}
        />
      </div>
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor="password">Contraseña</Label>
          {canResetPassword && (
            <Link href="/forgot-password" className="text-xs text-primary hover:underline">
              ¿Olvidaste tu contraseña?
            </Link>
          )}
        </div>
        <Input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          placeholder="••••••••"
          // Con el correo ya puesto solo falta la contraseña
          autoFocus={remembered !== null}
        />
      </div>

      <div className="flex items-center gap-2">
        <Checkbox id="remember" name="remember" defaultChecked={remembered !== null} />
        <Label htmlFor="remember" className="text-sm font-normal">
          Recordar mi correo
        </Label>
      </div>

      {formError && (
        <div className="rounded-md bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive">
          {formError}
        </div>
      )}

      <Button type="submit" disabled={isPending} className="w-full">
        {isPending ? "Entrando..." : "Entrar"}
      </Button>

      {allowRegistration && (
        <p className="text-center text-sm text-muted-foreground">
          ¿No tienes cuenta?{" "}
          <Link href="/register" className="text-primary hover:underline">
            Regístrate
          </Link>
        </p>
      )}
    </form>
  );
}

/** Solo rutas de la propia app: callbackUrl viene de la URL */
function safeCallback(url: string | undefined): string {
  return url && url.startsWith("/") && !url.startsWith("//") ? url : "/";
}

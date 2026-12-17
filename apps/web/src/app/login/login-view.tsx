"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { usePublicConfig } from "@/lib/api/queries";
import { isNative, useIsNative } from "@/lib/platform";
import { hasSession } from "@finanzas/client/session";
import { ServerPicker, useServerUrl } from "@/components/shared/server-picker";
import { LoginForm, safeCallback } from "./login-form";

export function LoginView() {
  const router = useRouter();
  const params = useSearchParams();
  const callbackUrl = params.get("callbackUrl") ?? undefined;
  const server = useServerUrl();
  const native = useIsNative();
  // La app nativa no sabe a quién preguntar hasta elegir servidor
  const ready = !native || server !== null;
  // Las peticiones miran la plataforma real: al hidratar, native aún es false
  const canAsk = ready && (!isNative() || server !== null);
  const config = usePublicConfig({ enabled: canAsk });

  // Con una sesión vigente no hay nada que hacer aquí (la app decide después
  // si toca cambiar la contraseña o la bienvenida)
  useEffect(() => {
    if (!canAsk) return;
    let cancelled = false;
    hasSession().then((yes) => {
      if (yes && !cancelled) router.replace(safeCallback(callbackUrl));
    });
    return () => {
      cancelled = true;
    };
  }, [canAsk, callbackUrl, router]);

  return (
    <>
      {params.get("reset") === "1" && (
        <div className="mb-4 rounded-md border border-primary/30 bg-primary/10 p-3 text-sm text-primary">
          Tu contraseña se actualizó. Inicia sesión con la nueva.
        </div>
      )}
      {ready && (
        <LoginForm
          callbackUrl={callbackUrl}
          allowRegistration={config.data?.allowRegistration ?? false}
          canResetPassword={config.data?.canResetPassword ?? false}
        />
      )}
      {native && <ServerPicker />}
    </>
  );
}

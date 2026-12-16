"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { usePublicConfig } from "@/lib/api/queries";
import { IS_NATIVE } from "@/lib/platform";
import { hasSession } from "@/lib/session";
import { ServerPicker, useServerUrl } from "@/components/shared/server-picker";
import { LoginForm, safeCallback } from "./login-form";

export function LoginView() {
  const router = useRouter();
  const params = useSearchParams();
  const callbackUrl = params.get("callbackUrl") ?? undefined;
  const server = useServerUrl();
  // La app nativa no sabe a quién preguntar hasta elegir servidor
  const ready = !IS_NATIVE || server !== null;
  const config = usePublicConfig({ enabled: ready });

  // Con una sesión vigente no hay nada que hacer aquí (la app decide después
  // si toca cambiar la contraseña o la bienvenida)
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    hasSession().then((yes) => {
      if (yes && !cancelled) router.replace(safeCallback(callbackUrl));
    });
    return () => {
      cancelled = true;
    };
  }, [ready, callbackUrl, router]);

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
      {IS_NATIVE && <ServerPicker />}
    </>
  );
}

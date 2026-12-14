"use client";

import { useSearchParams } from "next/navigation";
import { usePublicConfig } from "@/lib/api/queries";
import { IS_NATIVE } from "@/lib/platform";
import { ServerPicker, useServerUrl } from "@/components/shared/server-picker";
import { LoginForm } from "./login-form";

export function LoginView() {
  const params = useSearchParams();
  const server = useServerUrl();
  // La app nativa no sabe a quién preguntar hasta elegir servidor
  const ready = !IS_NATIVE || server !== null;
  const config = usePublicConfig({ enabled: ready });
  return (
    <>
      {params.get("reset") === "1" && (
        <div className="mb-4 rounded-md border border-primary/30 bg-primary/10 p-3 text-sm text-primary">
          Tu contraseña se actualizó. Inicia sesión con la nueva.
        </div>
      )}
      {ready && (
        <LoginForm
          callbackUrl={params.get("callbackUrl") ?? undefined}
          error={params.get("error") ?? undefined}
          allowRegistration={config.data?.allowRegistration ?? false}
          canResetPassword={config.data?.canResetPassword ?? false}
        />
      )}
      {IS_NATIVE && <ServerPicker />}
    </>
  );
}

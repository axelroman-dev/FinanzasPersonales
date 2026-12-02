"use client";

import { useSearchParams } from "next/navigation";
import { usePublicConfig } from "@/lib/api/queries";
import { LoginForm } from "./login-form";

export function LoginView() {
  const params = useSearchParams();
  const config = usePublicConfig();
  return (
    <>
      {params.get("reset") === "1" && (
        <div className="mb-4 rounded-md border border-primary/30 bg-primary/10 p-3 text-sm text-primary">
          Tu contraseña se actualizó. Inicia sesión con la nueva.
        </div>
      )}
      <LoginForm
        callbackUrl={params.get("callbackUrl") ?? undefined}
        error={params.get("error") ?? undefined}
        allowRegistration={config.data?.allowRegistration ?? false}
        canResetPassword={config.data?.canResetPassword ?? false}
      />
    </>
  );
}

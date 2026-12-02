import { Suspense } from "react";
import { AuthShell } from "@/components/shared/auth-shell";
import { ResetPasswordView } from "./reset-password-view";

export default function ResetPasswordPage() {
  return (
    <AuthShell subtitle="Crea una contraseña nueva">
      <Suspense>
        <ResetPasswordView />
      </Suspense>
    </AuthShell>
  );
}

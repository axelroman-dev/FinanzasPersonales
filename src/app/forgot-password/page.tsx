import { AuthShell } from "@/components/shared/auth-shell";
import { ForgotPasswordView } from "./forgot-password-view";

export default function ForgotPasswordPage() {
  return (
    <AuthShell subtitle="Recupera tu contraseña">
      <ForgotPasswordView />
    </AuthShell>
  );
}

import { Suspense } from "react";
import { AuthShell } from "@/components/shared/auth-shell";
import { LoginView } from "./login-view";

export default function LoginPage() {
  return (
    <AuthShell subtitle="Inicia sesión">
      <Suspense>
        <LoginView />
      </Suspense>
    </AuthShell>
  );
}

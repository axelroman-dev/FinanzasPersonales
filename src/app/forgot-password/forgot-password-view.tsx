"use client";

import Link from "next/link";
import { usePublicConfig } from "@/lib/api/queries";
import { ForgotPasswordForm } from "./forgot-password-form";

export function ForgotPasswordView() {
  const { data } = usePublicConfig();
  if (!data) return null;
  if (data.canResetPassword) return <ForgotPasswordForm />;
  return (
    <div className="space-y-4 text-center">
      <p className="text-sm text-muted-foreground">
        La recuperación por correo no está disponible. Pide a un administrador que te ayude a
        restablecer tu contraseña.
      </p>
      <Link href="/login" className="text-sm text-primary hover:underline">
        Volver a iniciar sesión
      </Link>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEmailLink } from "@/lib/api/queries";
import { ResetPasswordForm } from "./reset-password-form";

export function ResetPasswordView() {
  const token = useSearchParams().get("token") ?? "";
  const link = useEmailLink<{ email: string }>("/api/password/reset", token);

  if (link.isPending) return null;
  if (link.data) return <ResetPasswordForm token={token} email={link.data.email} />;
  return (
    <div className="space-y-4 text-center">
      <p className="text-sm text-muted-foreground">
        Este enlace no es válido o ya venció. Los enlaces duran 1 hora y solo se pueden usar una
        vez.
      </p>
      <Link href="/forgot-password" className="text-sm text-primary hover:underline">
        Pedir un enlace nuevo
      </Link>
    </div>
  );
}

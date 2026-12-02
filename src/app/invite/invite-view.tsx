"use client";

import { useSearchParams } from "next/navigation";
import { AuthShell } from "@/components/shared/auth-shell";
import { useEmailLink } from "@/lib/api/queries";
import { AcceptInviteForm } from "./accept-invite-form";

export function InviteView() {
  const token = useSearchParams().get("token") ?? "";
  const invite = useEmailLink<{ name: string; email: string }>("/api/invite/accept", token);

  if (invite.isPending) return <div className="min-h-screen" aria-busy="true" />;
  return (
    <AuthShell subtitle={invite.data ? "Crea tu contraseña" : "Invitación"}>
      {invite.data ? (
        <AcceptInviteForm token={token} name={invite.data.name} email={invite.data.email} />
      ) : (
        <p className="text-center text-sm text-muted-foreground">
          Esta invitación no es válida o ya venció (duran 7 días y solo se pueden usar una vez).
          Pide al administrador que te la reenvíe.
        </p>
      )}
    </AuthShell>
  );
}

"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "@/components/shared/sidebar";
import { SIDEBAR_COOKIE } from "@/lib/utils";
import { CHANGE_PASSWORD_PATH, WELCOME_PATH } from "@/lib/routes";
import { useAvailableUpdate, useMe } from "@/lib/api/queries";

/**
 * Marco de la app (menú lateral y contenido). Lee el usuario de la API, así
 * que funciona igual con la cookie de la web que con el token de las apps
 * nativas, y manda a la bienvenida o al cambio de contraseña si hace falta.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const me = useMe();
  const user = me.data;
  // Solo el admin puede actualizar el servidor
  const update = useAvailableUpdate(user?.role === "ADMIN");

  const redirectTo = !user
    ? null
    : user.mustChangePassword
      ? CHANGE_PASSWORD_PATH
      : !user.onboarded
        ? WELCOME_PATH
        : null;

  useEffect(() => {
    if (redirectTo) router.replace(redirectTo);
  }, [redirectTo, router]);

  if (me.error) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <p className="text-sm text-red-400">No se pudo cargar tu sesión: {me.error.message}</p>
      </div>
    );
  }
  if (!user || redirectTo) {
    return <div className="min-h-screen" aria-busy="true" />;
  }

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Sidebar
        user={{ name: user.name, email: user.email, role: user.role }}
        defaultCollapsed={readSidebarCookie()}
        update={update.data ?? null}
      />
      <main className="flex-1 min-w-0 md:min-h-screen">{children}</main>
    </div>
  );
}

/** El menú se renderiza solo en el navegador (tras cargar el usuario): se puede leer la cookie */
function readSidebarCookie(): boolean {
  return document.cookie.split("; ").includes(`${SIDEBAR_COOKIE}=1`);
}

"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Sidebar } from "@/components/shared/sidebar";
import { SIDEBAR_COOKIE } from "@finanzas/client/utils";
import { CHANGE_PASSWORD_PATH, WELCOME_PATH } from "@finanzas/shared/routes";
import { useAvailableUpdate, useMe } from "@/lib/api/queries";
import { NetworkError } from "@finanzas/client/api/client";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { isNative, useIsNative } from "@/lib/platform";
import { useServerUrl } from "@/components/shared/server-picker";
import { getServerUrl } from "@finanzas/client/native/server";

/**
 * Marco de la app (menú lateral y contenido). Lee el usuario de la API, así
 * que funciona igual en la web que en las apps nativas, y manda a la
 * bienvenida o al cambio de contraseña si hace falta.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  // App nativa sin servidor elegido: primero hay que elegirlo en el login
  const server = useServerUrl();
  const native = useIsNative();
  const needsServer = native && server === null;
  // La petición mira la plataforma real: al hidratar, native aún es false
  const me = useMe({ enabled: !needsServer && !(isNative() && server === null) });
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

  // Se lee el guardado directamente: al hidratar, useServerUrl aún da null
  useEffect(() => {
    if (isNative() && getServerUrl() === null) router.replace("/login");
  }, [router]);

  if (me.error) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="max-w-sm space-y-4 text-center">
          <p className="text-sm text-red-400">{me.error.message}</p>
          {me.error instanceof NetworkError && (
            <p className="text-xs text-muted-foreground">
              Revisa que el servidor esté encendido y que acepte este origen en CORS_ORIGINS.
            </p>
          )}
          <div className="flex justify-center gap-2">
            {native && (
              <Button variant="outline" onClick={() => router.push("/login")}>
                Cambiar servidor
              </Button>
            )}
            <Button onClick={() => me.refetch()} disabled={me.isFetching}>
              {me.isFetching && <Loader2 className="h-4 w-4 animate-spin" />}
              Reintentar
            </Button>
          </div>
        </div>
      </div>
    );
  }
  if (needsServer || !user || redirectTo) {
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

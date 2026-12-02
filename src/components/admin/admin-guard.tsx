"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useMe } from "@/lib/api/queries";

/**
 * Solo deja ver el panel a los admins; a los demás los manda al inicio. Es
 * para la navegación: la seguridad real está en la API (withAdmin).
 */
export function AdminGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { data: me } = useMe();
  const isAdmin = me?.role === "ADMIN";

  useEffect(() => {
    if (me && !isAdmin) router.replace("/");
  }, [me, isAdmin, router]);

  if (!isAdmin) return null;
  return <>{children}</>;
}

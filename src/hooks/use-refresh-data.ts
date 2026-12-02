"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";

/**
 * Después de guardar algo: vuelve a pedir los datos a la API y, mientras haya
 * páginas que aún leen en el servidor, también refresca la ruta.
 * Cuando todas lean de la API basta con invalidar las consultas.
 */
export function useRefreshData() {
  const router = useRouter();
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.invalidateQueries();
    router.refresh();
  }, [router, queryClient]);
}

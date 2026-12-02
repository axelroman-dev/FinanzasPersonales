"use client";

import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";

/** Después de guardar algo: vuelve a pedir a la API lo que se está mostrando */
export function useRefreshData() {
  const queryClient = useQueryClient();
  return useCallback(() => queryClient.invalidateQueries(), [queryClient]);
}

/**
 * Cuando cambia la sesión misma (terminó la bienvenida, cambió la
 * contraseña): borra todo lo guardado para que nada se lea con el estado
 * anterior, p. ej. que /api/me siga diciendo que falta la bienvenida.
 */
export function useResetSession() {
  const queryClient = useQueryClient();
  return useCallback(() => queryClient.clear(), [queryClient]);
}

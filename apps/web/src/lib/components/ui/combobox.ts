import { matchesWords } from "@finanzas/shared/text-search";

export type ComboboxOption = {
  value: string;
  /** Texto por el que se busca (y que se muestra si no hay `content`) */
  label: string;
  /** Más texto para buscar, p. ej. el nombre de la categoría principal */
  keywords?: string[];
  class?: string;
  disabled?: boolean;
};

export type ComboboxGroup = {
  key: string;
  /** Con título: lo pinta el snippet `heading` del Combobox */
  heading?: boolean;
  options: ComboboxOption[];
  class?: string;
};

/** Cada palabra buscada debe aparecer en la etiqueta o en sus palabras clave */
export function comboboxFilter(_value: string, search: string, keywords?: string[]): number {
  return matchesWords((keywords ?? []).join(" "), search) ? 1 : 0;
}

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

/** Sin mayúsculas ni acentos: "nomina" encuentra "Nómina" */
function normalize(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Cada palabra buscada debe aparecer en la etiqueta o en sus palabras clave */
export function comboboxFilter(_value: string, search: string, keywords?: string[]): number {
  const haystack = normalize((keywords ?? []).join(" "));
  const words = normalize(search).split(/\s+/).filter(Boolean);
  return words.every((w) => haystack.includes(w)) ? 1 : 0;
}

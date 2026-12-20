/** Sin mayúsculas ni acentos: "nomina" encuentra "Nómina" */
export function normalizeText(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Cada palabra buscada debe aparecer en el texto, en cualquier orden */
export function matchesWords(text: string, search: string): boolean {
  const haystack = normalizeText(text);
  return normalizeText(search).split(/\s+/).filter(Boolean).every((word) => haystack.includes(word));
}

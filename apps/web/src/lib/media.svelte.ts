/** Si la pantalla es de escritorio (lg, 1024 px): el mismo corte que el menú lateral */
const query = window.matchMedia("(min-width: 1024px)");

export const wide = $state({ value: query.matches });
query.addEventListener("change", (e) => (wide.value = e.matches));

/** Pantalla táctil como puntero principal (celular, tablet): sin teclado para escribir fechas */
const coarse = window.matchMedia("(pointer: coarse)");

export const touch = $state({ value: coarse.matches });
coarse.addEventListener("change", (e) => (touch.value = e.matches));

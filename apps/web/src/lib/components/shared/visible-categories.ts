type Option = { id: string; hidden?: boolean; children: { id: string; hidden?: boolean }[] };

/**
 * Las categorías que se pueden elegir: sin las ocultas, salvo la ya elegida,
 * para no perderla al editar un movimiento viejo.
 */
export function visibleCategories<T extends Option>(categories: T[], value: string): T[] {
  return categories.flatMap((cat) => {
    const children = cat.children.filter((sub) => sub.id === value || (!cat.hidden && !sub.hidden));
    // Sin ninguna a la vista no queda qué elegir
    if (children.length === 0 && (cat.hidden || cat.children.length > 0)) return [];
    return [{ ...cat, children }];
  });
}

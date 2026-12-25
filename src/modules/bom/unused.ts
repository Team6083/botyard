import type { BomLine, Item } from '../../api/part-numbers/client';

/**
 * The parts and assemblies no assembly uses. Creating an item only puts it in the item tree; until a line uses it, the
 * totals leave it out. Multibody parts cannot be used, and nothing is above the top-level assembly to use it.
 */
export function unusedItems(items: readonly Item[], lines: readonly BomLine[]): Item[] {
  const used = new Set(lines.filter((l) => l.childKind === 'item').map((l) => l.childId));
  return items.filter((i) => i.parentId !== null && i.type !== 'multibody' && i.status === 'active' && !used.has(i.id));
}

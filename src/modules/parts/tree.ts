import type { Item } from '../../api/part-numbers/client';

export interface TreeRow {
  item: Item;
  depth: number;
  hasChildren: boolean;
}

/** The part of a code after its type letter; an assembly and its parts share the start of it. */
const number = (item: Item) => item.code.slice(item.code.indexOf('-') + 1);

/** Parts before sub-assemblies, each by number. */
function compare(a: Item, b: Item): number {
  const assembly = Number(a.type === 'assembly') - Number(b.type === 'assembly');
  return assembly || number(a).localeCompare(number(b), 'en', { numeric: true });
}

export function childrenByParent(items: readonly Item[]): Map<string | null, Item[]> {
  const out = new Map<string | null, Item[]>();
  for (const item of items) out.set(item.parentId, [...(out.get(item.parentId) ?? []), item]);
  for (const list of out.values()) list.sort(compare);
  return out;
}

/**
 * The rows of the item tree, parents before children. `keep` filters: an item that does not match still shows when
 * something below it does. The children of `collapsed` items are left out.
 */
export function treeRows(items: readonly Item[], keep: (item: Item) => boolean, collapsed: ReadonlySet<string>): TreeRow[] {
  const children = childrenByParent(items);
  const walk = (parent: string | null, depth: number): TreeRow[] =>
    (children.get(parent) ?? []).flatMap((item) => {
      const below = walk(item.id, depth + 1);
      if (below.length === 0 && !keep(item)) return [];
      return [{ item, depth, hasChildren: below.length > 0 }, ...(collapsed.has(item.id) ? [] : below)];
    });
  return walk(null, 0);
}

/** The ids of an item and everything below it. */
export function subtreeIds(items: readonly Item[], id: string): Set<string> {
  const children = childrenByParent(items);
  const out = new Set<string>();
  const walk = (at: string) => {
    out.add(at);
    children.get(at)?.forEach((c) => walk(c.id));
  };
  walk(id);
  return out;
}

export function matchesText(item: Item, text: string): boolean {
  const q = text.trim().toLowerCase();
  return !q || item.name.toLowerCase().includes(q) || item.partNumber.toLowerCase().includes(q);
}

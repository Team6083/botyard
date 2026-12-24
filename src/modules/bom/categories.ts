import type { PartbookCategory } from '../../api/part-numbers/client';

/** The names from the top-level category down to this one: "Hardware / Bearings". Undefined for an unknown id. */
export function categoryPath(categories: readonly PartbookCategory[], id: string): string | undefined {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const names: string[] = [];
  const seen = new Set<string>();
  for (let at = byId.get(id); at && !seen.has(at.id); at = at.parentId ? byId.get(at.parentId) : undefined) {
    seen.add(at.id);
    names.unshift(at.name);
  }
  return names.length ? names.join(' / ') : undefined;
}

/** Every category as a choice, by its full path. */
export function categoryOptions(categories: readonly PartbookCategory[]) {
  return categories
    .map((c) => ({ value: c.id, label: categoryPath(categories, c.id) ?? c.name }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

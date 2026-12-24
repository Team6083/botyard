import { z } from 'zod';
import type { Item, ItemCreate, ItemUpdate } from '../../api/part-numbers/client';
import { optionalText, requiredText } from '../../components/ui/form';

export const itemSchema = z.object({
  type: z.enum(['assembly', 'part', 'multibody']),
  parentId: z.string().min(1, 'common:fieldCodes.required'),
  name: requiredText(100),
  description: optionalText(2000),
  sourceId: z.string(),
  materialId: z.string(),
  revision: z.string().trim().regex(/^([1-9]\d?)?$/, 'parts:revisionInvalid'),
});

/** The form's values; "" stands for none. */
export type ItemValues = z.infer<typeof itemSchema>;

export function emptyValues(parentId: string): ItemValues {
  return { type: 'part', parentId, name: '', description: '', sourceId: '', materialId: '', revision: '' };
}

export function valuesOf(item: Item): ItemValues {
  return {
    type: item.type,
    // The top-level assembly has no parent; its form does not show one either.
    parentId: item.parentId ?? 'top',
    name: item.name,
    description: item.description,
    sourceId: item.sourceId ?? '',
    materialId: item.material?.id ?? '',
    revision: item.revision ? String(item.revision) : '',
  };
}

/** The fields that only some types have. */
export const hasMaterial = (type: Item['type']) => type !== 'assembly';
export const hasSourceAndRevision = (type: Item['type']) => type === 'part';

export function createBody(v: ItemValues): ItemCreate {
  return {
    type: v.type,
    parentId: v.parentId,
    name: v.name,
    description: v.description,
    ...(hasMaterial(v.type) && v.materialId ? { materialId: v.materialId } : {}),
    ...(hasSourceAndRevision(v.type) && v.sourceId ? { sourceId: v.sourceId } : {}),
    ...(hasSourceAndRevision(v.type) && v.revision ? { revision: Number(v.revision) } : {}),
  };
}

/** Only what changed. */
export function patchBody(item: Item, v: ItemValues): ItemUpdate {
  const old = valuesOf(item);
  const patch: ItemUpdate = {};
  if (v.name !== old.name) patch.name = v.name;
  if (v.description !== old.description) patch.description = v.description;
  if (hasMaterial(item.type) && v.materialId !== old.materialId) patch.materialId = v.materialId || null;
  if (hasSourceAndRevision(item.type) && v.sourceId !== old.sourceId) patch.sourceId = v.sourceId || null;
  if (hasSourceAndRevision(item.type) && v.revision !== old.revision) patch.revision = v.revision ? Number(v.revision) : null;
  return patch;
}

/** An item as a choice in a picker. */
export const itemOption = (item: Item) => ({ value: item.id, label: `${item.partNumber} ${item.name}` });

/** A revision the way exported files carry it: 3 -> R03. */
export function revisionText(revision: number): string {
  return `R${String(revision).padStart(2, '0')}`;
}

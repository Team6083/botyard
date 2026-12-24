import { describe, expect, it } from 'vitest';
import type { Item } from '../../api/part-numbers/client';
import { createBody, emptyValues, itemSchema, patchBody, valuesOf } from './itemForm';

const part = { type: 'part', parentId: 'a', name: 'Plate', description: '', sourceId: 'm', material: { id: 'al', name: 'Al' }, revision: 3 } as Item;

describe('item form', () => {
  it('sends only what changed, and null for a cleared field', () => {
    expect(patchBody(part, valuesOf(part))).toEqual({});
    expect(patchBody(part, { ...valuesOf(part), name: 'Plate 2', sourceId: '', materialId: '', revision: '' })).toEqual({
      name: 'Plate 2', sourceId: null, materialId: null, revision: null,
    });
  });
  it('leaves out the fields the type does not have', () => {
    const v = { ...emptyValues('a'), name: 'X', sourceId: 'm', materialId: 'al', revision: '2' };
    expect(createBody(v)).toMatchObject({ sourceId: 'm', materialId: 'al', revision: 2 });
    expect(createBody({ ...v, type: 'multibody' })).toEqual({ type: 'multibody', parentId: 'a', name: 'X', description: '', materialId: 'al' });
    expect(createBody({ ...v, type: 'assembly' })).toEqual({ type: 'assembly', parentId: 'a', name: 'X', description: '' });
  });
  it.each([['', true], ['1', true], ['99', true], ['0', false], ['100', false], ['1.5', false], ['a', false]])('revision %j valid: %s', (revision, ok) => {
    expect(itemSchema.safeParse({ ...emptyValues('a'), name: 'X', revision }).success).toBe(ok);
  });
});

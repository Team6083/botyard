import { describe, expect, it } from 'vitest';
import type { Item } from '../../api/part-numbers/client';
import { matchesText, subtreeIds, treeRows } from './tree';

const item = (id: string, parentId: string | null, type: Item['type'], code: string, name = id): Item =>
  ({ id, parentId, type, code, name, partNumber: `AB-26-${code}` }) as Item;

const items = [
  item('drive', 'top', 'assembly', 'A-0100'),
  item('top', null, 'assembly', 'A-0000'),
  item('gear', 'gearbox', 'part', 'P-0201', 'Gear'),
  item('gearbox', 'drive', 'assembly', 'A-0200'),
  item('plate2', 'drive', 'part', 'P-0102'),
  item('plate1', 'drive', 'multibody', 'M-0101'),
];
const rows = (keep: (i: Item) => boolean = () => true, collapsed: string[] = []) =>
  treeRows(items, keep, new Set(collapsed)).map((r) => `${r.depth}${r.item.id}${r.hasChildren ? '+' : ''}`);

describe('treeRows', () => {
  it('lists parents before children, parts before sub-assemblies, by number', () => {
    expect(rows()).toEqual(['0top+', '1drive+', '2plate1', '2plate2', '2gearbox+', '3gear']);
  });
  it('keeps the assemblies above a match', () => {
    expect(rows((i) => matchesText(i, 'GEAR') && i.type === 'part')).toEqual(['0top+', '1drive+', '2gearbox+', '3gear']);
    expect(rows((i) => matchesText(i, 'ab-26-m-0101'))).toEqual(['0top+', '1drive+', '2plate1']);
  });
  it('leaves out what is below a collapsed assembly', () => {
    expect(rows(undefined, ['drive'])).toEqual(['0top+', '1drive+']);
  });
});

it('subtreeIds holds the item and everything below it', () => {
  expect([...subtreeIds(items, 'gearbox')].sort()).toEqual(['gear', 'gearbox']);
});

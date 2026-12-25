import { beforeAll, expect, it } from 'vitest';
import type { BomTotals } from '../../api/part-numbers/client';
import i18n from '../../i18n';
import { itemsCsv, purchasedCsv, toCsv } from './csv';

beforeAll(() => i18n.changeLanguage('en'));
const t = i18n.getFixedT('en', 'bom');
const lines = (csv: string) => csv.slice(1).split('\r\n');

it('quotes what CSV needs quoted, starts with a BOM and leaves empty cells empty', () => {
  expect(toCsv([['a,b', 'say "hi"', 'two\nlines', null, undefined, 0]])).toBe('\uFEFF"a,b","say ""hi""","two\nlines",,,0\r\n');
});
it.each(['=1+1', '+1', '-1', '@SUM(A1)', '\tx'])('does not let %j run as a formula', (text) => {
  expect(toCsv([[text]])).toBe(`\uFEFF'${text}\r\n`);
});
it('escapes a formula that also needs quotes', () => {
  expect(toCsv([['=HYPERLINK("x","y")']])).toBe('\uFEFF"\'=HYPERLINK(""x"",""y"")"\r\n');
});
it('writes items without a material or revision', () => {
  const item = { itemId: 'a', code: 'P-0101', partNumber: 'AB-26-P-0101', name: '側板', type: 'part', total: 8, spares: 2, required: 10, spareSource: 'rule', material: null, revision: null };
  const items = [item, { ...item, material: { id: 'm', name: 'Aluminium' }, revision: 3 }] as BomTotals['items'];
  expect(lines(itemsCsv(t, items))).toEqual([
    'Part number,Name,Type,Material,Revision,Total,Spares,Required',
    'AB-26-P-0101,側板,Part,,,8,2,10',
    'AB-26-P-0101,側板,Part,Aluminium,R03,8,2,10',
    '',
  ]);
});
it('writes the link and note of custom parts for a release only', () => {
  const purchased = [{ kind: 'custom', id: 'c', name: 'Bearing', brand: 'NSK', model: '608', total: 1, spares: 0, required: 1, spareSource: 'none' }] as unknown as BomTotals['purchased'];
  expect(lines(purchasedCsv(t, purchased))[1]).toBe('Bearing,NSK / 608,Custom,1,0,1');
  const details = [{ kind: 'custom' as const, id: 'c', name: 'Bearing', brand: 'NSK', model: '608', url: 'https://example.org/608', note: 'Sealed' }];
  expect(lines(purchasedCsv(t, purchased, details))[1]).toBe('Bearing,NSK / 608,Custom,1,0,1,https://example.org/608,Sealed');
});
it('writes everyone who makes a part into one cell, so that a part stays one row', () => {
  const part = { manufacturerParts: [{ company: 'NSK', mpn: '608' }, { company: 'SKF', mpn: '608-2Z' }] };
  const purchased = [{ kind: 'partbook', id: 'x', name: 'Bearing', part, total: 1, spares: 0, required: 1, spareSource: 'none' }] as unknown as BomTotals['purchased'];
  expect(lines(purchasedCsv(t, purchased)).slice(0, 2)).toEqual(['Name,Brand and model,Type,Total,Spares,Required', 'Bearing,NSK / 608; SKF / 608-2Z,COTs,1,0,1']);
});

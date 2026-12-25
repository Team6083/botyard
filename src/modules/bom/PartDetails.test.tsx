import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import type { CurrentSession } from '../../auth/useSession';
import i18n from '../../i18n';
import { renderApp } from '../../test/renderApp';
import { makers, type Made, type PartbookDetails } from './maker';

const session = vi.hoisted(() => ({ user: null as CurrentSession['user'], signIn: vi.fn(), signOut: vi.fn() }));
vi.mock('../../auth/useSession', async (original) => ({ ...(await original<typeof import('../../auth/useSession')>()), useSession: () => session }));
vi.mock('../../config', async (original) => ({ ...(await original<typeof import('../../config')>()), useRuntimeConfig: () => ({}) }));

beforeAll(() => i18n.changeLanguage('en'));
afterEach(() => vi.unstubAllGlobals());

const t = (key: string, o: Record<string, string | number> = {}) => i18n.t(`bom:${key}`, o);
const BOM = '/projects/ab/26/bom';
const made = (id: string, company: string, mpn: string, url: string | null = null) => ({ id, company, mpn, url, description: '' });
const part = (more: Partial<PartbookDetails> = {}): PartbookDetails => ({
  name: '608 bearing', description: 'Sealed', category: ['Hardware', 'Bearings'], unit: null, status: 'active',
  parameters: [{ name: 'Bore', value: '8', unit: 'mm' }, { name: 'Seal', value: '2RS', unit: null }],
  manufacturerParts: [made('m1', 'SKF', '608-2Z', 'https://skf.example/608'), made('m2', '', '608ZZ', 'javascript:alert(1)'), made('m3', 'NSK', 'F-608')],
  supplierParts: [
    { id: 's1', company: 'Shop', sku: '123-456', url: 'https://shop.example/123', packQuantity: '10', packUnit: null, manufacturerPartId: 'm1', description: '' },
    { id: 's2', company: 'Store', sku: null, url: 'https://store.example/x', packQuantity: '1', packUnit: 'box', manufacturerPartId: 'gone', description: 'Box of 50' },
  ],
  fetchedAt: '2026-01-02T00:00:00Z',
  ...more,
});
const show = async (child: Made & { name: string }) => {
  renderApp(`${BOM}/totals`, {
    'GET /projects/ab/26': () => [200, { id: 'p', orgKey: 'ab', orgName: 'Alpha', orgStatus: 'active', key: '26', name: 'Robot 26', prefix: 'AB-26', visibility: 'public', myScopes: ['numbering:view', 'bom:view'] }],
    [`GET ${BOM}`]: () => [200, { version: 1, lineCount: 1, problems: [] }],
    'GET /projects/ab/26/items': () => [200, { items: [] }],
    [`GET ${BOM}/lines`]: () => [200, { items: [] }],
    [`GET ${BOM}/overrides`]: () => [200, { items: [] }],
    [`GET ${BOM}/totals`]: () => [200, { version: 1, items: [], purchased: [{ kind: 'partbook', id: 'x', total: 1, spares: 0, required: 1, spareSource: 'none', status: 'active', ...child }] }],
  });
  return within(await screen.findByRole('table', { name: t('purchased') }));
};

it('lists every maker, and tells none from not known', () => {
  expect(makers({ part: part() })).toEqual(['SKF / 608-2Z', '608ZZ', 'NSK / F-608']);
  // The current list counts, even if it is empty.
  expect(makers({ part: part({ manufacturerParts: [] }), brand: 'Old', model: 'X' })).toEqual([]);
  expect(makers({ brand: 'NSK', model: '608' })).toEqual(['NSK / 608']);
  expect(makers({})).toEqual([]);
});

const open = async (table: Awaited<ReturnType<typeof show>>, name: string) => {
  fireEvent.click(table.getByRole('button', { name }));
  return within(await screen.findByRole('dialog', { name }));
};

it('shows only the name in the table, and everything about the part behind it', async () => {
  const table = await show({ name: '608 bearing', part: part() });
  expect(table.queryByText(/608-2Z/)).toBeNull();
  const d = await open(table, '608 bearing');
  for (const text of [t('category'), 'Hardware / Bearings', '8 mm', '2RS', 'F-608', t('companyGone')]) expect(d.getByText(text)).toBeTruthy();
  expect(d.getByText(t('forModel', { model: '608-2Z' }))).toBeTruthy();
  expect(d.getByText(t('forModel', { model: t('inactiveModel') }))).toBeTruthy();
  expect(d.getByText(t('packOf', { quantity: '10', unit: t('pieces') }))).toBeTruthy();
  expect(d.getByText(t('packOf', { quantity: '1', unit: 'box' }))).toBeTruthy();
  // Only web addresses become links.
  expect(d.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['https://skf.example/608', 'https://shop.example/123', 'https://store.example/x']);
});

it('leaves out what partbook does not have', async () => {
  const d = await open(await show({ name: 'Bolt', part: part({ manufacturerParts: [], supplierParts: [], parameters: [] }) }), 'Bolt');
  for (const key of ['specifications', 'maker', 'suppliers']) expect(d.queryByText(t(key))).toBeNull();
});

it('shows the brand and model of a part without details, and only text when nothing is known', async () => {
  const d = await open(await show({ name: 'Old bearing', brand: 'NSK', model: '608' }), 'Old bearing');
  expect(d.getByText('NSK')).toBeTruthy();
  expect(d.getByText('608')).toBeTruthy();
  cleanup();
  const table = await show({ name: 'Mystery' });
  expect(table.getByText('Mystery')).toBeTruthy();
  expect(table.queryByRole('button', { name: 'Mystery' })).toBeNull();
});

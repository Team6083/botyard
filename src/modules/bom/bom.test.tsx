import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BomLine, Item, Scope } from '../../api/part-numbers/client';
import type { CurrentSession } from '../../auth/useSession';
import i18n from '../../i18n';
import { apiError, renderApp, type Answer, type Handlers } from '../../test/renderApp';
import { categoryPath } from './categories';

const session = vi.hoisted(() => ({ user: null as CurrentSession['user'], signIn: vi.fn(), signOut: vi.fn() }));
vi.mock('../../auth/useSession', async (original) => ({ ...(await original<typeof import('../../auth/useSession')>()), useSession: () => session }));
vi.mock('../../config', async (original) => ({ ...(await original<typeof import('../../config')>()), useRuntimeConfig: () => ({}) }));

beforeAll(() => i18n.changeLanguage('en'));
afterEach(() => vi.unstubAllGlobals());

const t = (key: string, o: Record<string, string | number> = {}) => i18n.t(`bom:${key}`, o);
const BOM = '/projects/ab/26/bom';
const item = (id: string, parentId: string | null, type: Item['type'], code: string, name: string): Item => ({
  id, parentId, type, code, name, projectKey: 'ab/26', scheme: 'xxyy', partNumber: `ab-26-${code}`, schemeData: {}, sourceId: null, material: null,
  revision: null, description: '', status: 'active', folderPath: '', createdAt: '2026-01-02T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z', version: 1,
});
const items = [item('top', null, 'assembly', 'A-0000', 'Robot'), item('drive', 'top', 'assembly', 'A-0100', 'Drivetrain'), item('plate', 'drive', 'part', 'P-0101', 'Side plate')];
const line: BomLine = {
  id: 'l1', parentItemId: 'drive', parent: { partNumber: 'ab-26-A-0100', name: 'Drivetrain', status: 'active' }, childKind: 'item', childId: 'plate',
  child: { partNumber: 'ab-26-P-0101', name: 'Side plate', type: 'part', status: 'active' }, quantity: 2, note: '', problems: [], version: 3,
  createdAt: '2026-01-02T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z',
};
const totals = { version: 5, items: [{ itemId: 'plate', code: 'P-0101', partNumber: 'ab-26-P-0101', name: 'Side plate', type: 'part', total: 8, spares: 2, required: 10, spareSource: 'rule', material: null, revision: null }], purchased: [] };

let scopes: Scope[];
let draft: { version: number; lineCount: number; problems: unknown[] };
beforeEach(() => {
  session.user = { name: 'Eva' } as CurrentSession['user'];
  scopes = ['numbering:view', 'bom:view', 'bom:edit', 'bom:release'];
  draft = { version: 5, lineCount: 1, problems: [] };
});
const handlers = (more: Handlers = {}): Handlers => ({
  'GET /projects/ab/26': () => [200, { id: 'p', orgKey: 'ab', orgName: 'Alpha', key: '26', name: 'Robot 26', prefix: 'ab-26', visibility: 'public', myScopes: scopes }],
  'GET /projects/ab/26/items': () => [200, { items }],
  [`GET ${BOM}`]: () => [200, draft],
  [`GET ${BOM}/lines`]: () => [200, { items: [line] }],
  [`GET ${BOM}/totals`]: () => [200, totals],
  [`GET ${BOM}/overrides`]: () => [200, { items: [] }],
  [`GET ${BOM}/custom-parts`]: () => [200, { items: [] }],
  [`GET ${BOM}/spare-rules`]: () => [200, { items: [] }],
  'GET /materials': () => [200, { items: [{ id: 'al', name: 'Aluminium', status: 'active' }] }],
  'GET /partbook/categories': () => [200, { items: [{ id: 'c1', name: 'Hardware', parentId: null }, { id: 'c2', name: 'Bearings', parentId: 'c1' }] }],
  ...more,
});
const openMenu = async (value: string) => {
  const table = await screen.findByRole('table');
  fireEvent.click(within(table).getAllByRole('button', { name: /actions/i }).at(-1)!);
  fireEvent.click(await screen.findByRole('menuitem', { name: value }));
  return within(await screen.findByRole('dialog'));
};

describe('draft', () => {
  it('opens its pages from the tabs', async () => {
    renderApp(BOM, handlers());
    fireEvent.click(await screen.findByRole('tab', { name: t('totals') }));
    expect(await screen.findByRole('heading', { name: t('ownParts') })).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: i18n.t('parts:tab') }));
    expect(await screen.findByPlaceholderText(i18n.t('parts:search'))).toBeTruthy();
  });
  it('is read-only for an anonymous visitor', async () => {
    session.user = null;
    scopes = ['numbering:view', 'bom:view'];
    renderApp(`${BOM}?assembly=A-0100`, handlers());
    expect(await screen.findAllByRole('link', { name: 'Side plate' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: t('addLine') })).toBeNull();
    expect(screen.queryByRole('button', { name: t('release') })).toBeNull();
  });
  it('lists the problems with links to where they are fixed, and hides the release', async () => {
    draft.problems = [{ code: 'missing_revision', lineIds: ['l1'], itemIds: ['plate'] }, { code: 'obsolete_reference', lineIds: ['l1'], itemIds: ['plate'] }];
    renderApp(BOM, handlers());
    expect((await screen.findByRole('link', { name: 'ab-26-P-0101 Side plate' })).getAttribute('href')).toBe('/projects/ab/26/parts/P-0101');
    expect(screen.getByRole('link', { name: 'Drivetrain: Side plate' }).getAttribute('href')).toBe(`${BOM}?assembly=A-0100`);
    expect(screen.queryByRole('button', { name: t('release') })).toBeNull();
  });
});

describe('releasing', () => {
  it('sends the version of the draft on screen, and shows what blocks it', async () => {
    const sent: (string | null)[] = [];
    renderApp(BOM, handlers({
      [`POST ${BOM}/releases`]: (r) => {
        sent.push(r.headers.get('If-Match'));
        return apiError(409, 'release_blocked', { problems: [{ code: 'missing_revision', lineIds: ['l1'], itemIds: ['plate'] }] });
      },
    }));
    fireEvent.click(await screen.findByRole('button', { name: t('release') }));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.click(dialog.getByRole('button', { name: t('release') }));
    expect(await dialog.findByRole('link', { name: 'ab-26-P-0101 Side plate' })).toBeTruthy();
    expect(sent).toEqual(['"5"']);
  });
  it.each([[503, 'upstream_unavailable'], [504, 'upstream_timeout']])('says that partbook is down for %i', async (status, code) => {
    renderApp(BOM, handlers({ [`POST ${BOM}/releases`]: () => apiError(status, code) }));
    fireEvent.click(await screen.findByRole('button', { name: t('release') }));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.click(dialog.getByRole('button', { name: t('release') }));
    expect(await dialog.findByText(i18n.t('errors.upstream_unavailable'))).toBeTruthy();
  });
});

describe('overrides', () => {
  const run = async (overrides: unknown[]) => {
    const sent: { match: string | null; none: string | null; body: unknown }[] = [];
    renderApp(`${BOM}/totals`, handlers({
      [`GET ${BOM}/overrides`]: () => [200, { items: overrides }],
      [`PUT ${BOM}/overrides/item/plate`]: async (r): Promise<Answer> => {
        sent.push({ match: r.headers.get('If-Match'), none: r.headers.get('If-None-Match'), body: await r.json() });
        return [200, {}];
      },
    }));
    const dialog = await openMenu(t('adjust'));
    fireEvent.change(await dialog.findByLabelText(t('spares')), { target: { value: '4' } });
    fireEvent.click(dialog.getByRole('button', { name: i18n.t('actions.save') }));
    await waitFor(() => expect(sent).toHaveLength(1));
    return sent[0];
  };
  it('creates with If-None-Match', async () => {
    expect(await run([])).toEqual({ match: null, none: '*', body: { materialId: null, spares: 4 } });
  });
  it('replaces with If-Match and keeps the other field', async () => {
    expect(await run([{ targetKind: 'item', targetId: 'plate', materialId: 'al', spares: 1, version: 6 }])).toEqual({ match: '"6"', none: null, body: { materialId: 'al', spares: 4 } });
  });
});

it('offers only deleting for an old override on an assembly', async () => {
  renderApp(`${BOM}/overrides`, handlers({ [`GET ${BOM}/overrides`]: () => [200, { items: [{ targetKind: 'item', targetId: 'drive', materialId: null, spares: 1, version: 1 }] }] }));
  const table = await screen.findByRole('table');
  fireEvent.click(within(table).getByRole('button', { name: /actions/i }));
  expect(await screen.findByRole('menuitem', { name: i18n.t('actions.delete') })).toBeTruthy();
  expect(screen.queryByRole('menuitem', { name: i18n.t('actions.edit') })).toBeNull();
});

describe('spare rules', () => {
  const rule = { id: 'r1', targetKind: 'partbookCategory', targetId: 'c2', ratio: 0.29, add: 1, min: 2, version: 1 };
  it('shows the category by its path and the ratio in percent', async () => {
    renderApp(`${BOM}/spare-rules`, handlers({ [`GET ${BOM}/spare-rules`]: () => [200, { items: [rule] }] }));
    expect((await screen.findAllByText('Hardware / Bearings')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('29%').length).toBeGreaterThan(0);
  });
  it('keeps the rules on screen without partbook, never showing an id', async () => {
    renderApp(`${BOM}/spare-rules`, handlers({ [`GET ${BOM}/spare-rules`]: () => [200, { items: [rule] }], 'GET /partbook/categories': () => apiError(503, 'upstream_unavailable') }));
    expect(await screen.findByText(i18n.t('errors.upstream_unavailable'))).toBeTruthy();
    expect(screen.getAllByText(t('nameUnavailable')).length).toBeGreaterThan(0);
    expect(screen.queryByText('c2')).toBeNull();
  });
});

describe('line conflicts', () => {
  it('closes the editor when the line was deleted meanwhile', async () => {
    let lines = [line];
    renderApp(`${BOM}?assembly=A-0100`, handlers({
      [`GET ${BOM}/lines`]: () => [200, { items: lines }],
      [`PATCH ${BOM}/lines/l1`]: () => {
        lines = [];
        return apiError(412, 'version_conflict');
      },
    }));
    const dialog = await openMenu(i18n.t('actions.edit'));
    fireEvent.change(dialog.getByLabelText(new RegExp(`^${t('quantity')}`)), { target: { value: '9' } });
    fireEvent.click(dialog.getByRole('button', { name: i18n.t('actions.save') }));
    fireEvent.click(await dialog.findByRole('button', { name: i18n.t('actions.loadLatest') }));
    expect(await screen.findByText(i18n.t('goneMeanwhile'))).toBeTruthy();
  });
});

it('categoryPath survives an unknown parent and a loop', () => {
  expect(categoryPath([{ id: 'a', name: 'A', parentId: 'gone' }], 'a')).toBe('A');
  expect(categoryPath([{ id: 'a', name: 'A', parentId: 'b' }, { id: 'b', name: 'B', parentId: 'a' }], 'a')).toBe('B / A');
  expect(categoryPath([], 'a')).toBeUndefined();
});

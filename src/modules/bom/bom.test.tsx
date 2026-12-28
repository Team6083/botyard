import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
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
let orgStatus: string;
let draft: { version: number; lineCount: number; problems: unknown[] };
beforeEach(() => {
  session.user = { name: 'Eva' } as CurrentSession['user'];
  scopes = ['numbering:view', 'bom:view', 'bom:edit', 'bom:release'];
  orgStatus = 'active';
  draft = { version: 5, lineCount: 1, problems: [] };
});
const handlers = (more: Handlers = {}): Handlers => ({
  'GET /projects/ab/26': () => [200, { id: 'p', orgKey: 'ab', orgName: 'Alpha', orgStatus, key: '26', name: 'Robot 26', prefix: 'ab-26', visibility: 'public', myScopes: scopes }],
  'GET /projects/ab/26/items': () => [200, { items }],
  [`GET ${BOM}`]: () => [200, draft],
  [`GET ${BOM}/lines`]: () => [200, { items: [line] }],
  [`GET ${BOM}/totals`]: () => [200, totals],
  [`GET ${BOM}/overrides`]: () => [200, { items: [] }],
  [`GET ${BOM}/custom-parts`]: () => [200, { items: [] }],
  [`GET ${BOM}/spare-rules`]: () => [200, { items: [] }],
  [`GET ${BOM}/releases`]: () => [200, { items: [] }],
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

describe('items no assembly uses', () => {
  it('are named on the totals, with a link to the assembly to add them to', async () => {
    renderApp(`${BOM}/totals`, handlers());
    expect(await screen.findByText(t('notInTotals', { count: 1 }))).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Robot: Drivetrain' }).getAttribute('href')).toBe(`${BOM}?assembly=A-0000`);
    // Used by the drivetrain; adding that is enough.
    expect(screen.queryByRole('link', { name: 'Drivetrain: Side plate' })).toBeNull();
  });
  it('show quantity 0 in their assembly, and typing a quantity adds the line', async () => {
    const sent: unknown[] = [];
    let lines = [line];
    renderApp(BOM, handlers({
      [`GET ${BOM}/lines`]: () => [200, { items: lines }],
      [`POST ${BOM}/lines`]: async (r) => {
        sent.push(await r.json());
        const added: BomLine = { ...line, id: 'l2', parentItemId: 'top', childId: 'drive', quantity: 4, child: { partNumber: 'ab-26-A-0100', name: 'Drivetrain', type: 'assembly', status: 'active' } };
        lines = [line, added];
        return [201, added];
      },
    }));
    const label = t('quantityOf', { name: 'Drivetrain' });
    const table = within(await screen.findByRole('table'));
    expect(table.getByText(t('noQuantity'))).toBeTruthy();
    // There is no line to delete or to note something on.
    expect(table.queryByRole('button', { name: /actions/i })).toBeNull();
    fireEvent.click(table.getByRole('button', { name: `${label}: 0` }));
    const input = await table.findByRole('textbox', { name: label });
    fireEvent.change(input, { target: { value: '4' } });
    await act(async () => undefined);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(await table.findByRole('button', { name: `${label}: 4` })).toBeTruthy();
    expect(sent).toEqual([{ parentItemId: 'top', childKind: 'item', childId: 'drive', quantity: 4, note: '' }]);
    expect(table.queryByText(t('noQuantity'))).toBeNull();
    expect(table.getByRole('button', { name: /actions/i })).toBeTruthy();
  });
  it('cannot be given a quantity by a viewer', async () => {
    scopes = ['numbering:view', 'bom:view'];
    renderApp(BOM, handlers());
    const table = within(await screen.findByRole('table'));
    expect(table.getByText(t('noQuantity'))).toBeTruthy();
    expect(table.queryByRole('button', { name: /^Quantity/ })).toBeNull();
  });
});

describe('releasing', () => {
  // Locked until the releases are read.
  const submit = async (dialog: Pick<typeof screen, 'getByRole'>) => {
    const button = dialog.getByRole<HTMLButtonElement>('button', { name: t('release') });
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
  };
  const summary = (major: number, minor: number) => ({
    id: `r${major}.${minor}`, releaseNo: minor ? `${major}.${minor}` : `${major}`, major, minor, label: '', note: '', draftVersion: 1, warnings: [], releasedAt: '2026-01-02T00:00:00Z', version: 1,
  });
  const releaseWith = async (list: () => Answer, choose?: string) => {
    const sent: unknown[] = [];
    renderApp(BOM, handlers({
      [`GET ${BOM}/releases`]: list,
      [`POST ${BOM}/releases`]: async (r) => {
        sent.push(await r.json());
        return [201, { ...summary(2, 2), snapshot: { lines: [], overrides: [], spareRules: [], items: [], purchased: [], totals } }];
      },
      [`GET ${BOM}/releases/2.2`]: () => [200, { ...summary(2, 2), snapshot: { lines: [], overrides: [], spareRules: [], items: [], purchased: [], totals } }],
      [`GET ${BOM}/releases/2.2/share-link`]: () => apiError(404, 'not_found'),
    }));
    fireEvent.click(await screen.findByRole('button', { name: t('release') }));
    const dialog = within(await screen.findByRole('dialog'));
    if (choose) {
      const select = await dialog.findByLabelText<HTMLSelectElement>(t('version'), undefined, { timeout: 4000 });
      expect(select.value).toBe('major');
      fireEvent.change(select, { target: { value: within(select).getByRole<HTMLOptionElement>('option', { name: choose }).value } });
    }
    await submit(dialog);
    expect(await screen.findByRole('heading', { name: 'v2.2' })).toBeTruthy();
    return sent;
  };
  it('corrects the newest release, and opens it at its number', async () => {
    const sent = await releaseWith(() => [200, { items: [summary(2, 1), summary(2, 0), summary(1, 0)] }], t('releaseKindNext.minor', { no: '2.2' }));
    expect(sent).toEqual([{ kind: 'minor', label: '', note: '' }]);
  });
  it('offers the next major number', async () => {
    const sent = await releaseWith(() => [200, { items: [summary(2, 1)] }], t('releaseKindNext.major', { no: '3' }));
    expect(sent).toEqual([{ kind: 'major', label: '', note: '' }]);
  });
  it('still offers both, without numbers, when the releases cannot be read', async () => {
    const sent = await releaseWith(() => apiError(403, 'forbidden'), t('releaseKind.minor'));
    expect(sent).toEqual([{ kind: 'minor', label: '', note: '' }]);
  });
  it('does not ask for the first release', async () => {
    renderApp(BOM, handlers());
    fireEvent.click(await screen.findByRole('button', { name: t('release') }));
    const dialog = within(await screen.findByRole('dialog'));
    await waitFor(() => expect(dialog.getByRole<HTMLButtonElement>('button', { name: t('release') }).disabled).toBe(false));
    expect(dialog.queryByLabelText(t('version'))).toBeNull();
  });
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
    await submit(dialog);
    expect(await dialog.findByRole('link', { name: 'ab-26-P-0101 Side plate' })).toBeTruthy();
    expect(sent).toEqual(['"5"']);
  });
  it.each([[503, 'upstream_unavailable'], [504, 'upstream_timeout']])('says that partbook is down for %i', async (status, code) => {
    renderApp(BOM, handlers({ [`POST ${BOM}/releases`]: () => apiError(status, code) }));
    fireEvent.click(await screen.findByRole('button', { name: t('release') }));
    const dialog = within(await screen.findByRole('dialog'));
    await submit(dialog);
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

describe('editing in the table', () => {
  /** Types over the value shown under `label` and presses Enter. */
  const edit = async (label: string, value: string) => {
    const table = within(await screen.findByRole('table', { name: /Side plate|Drivetrain|Parts and assemblies/ }));
    const preview = await table.findByRole('button', { name: new RegExp(`^${label}: `) });
    fireEvent.click(preview);
    const input = await table.findByRole('textbox', { name: label });
    fireEvent.change(input, { target: { value } });
    // The field takes in what was typed before the next key.
    await act(async () => undefined);
    fireEvent.keyDown(input, { key: 'Enter' });
    // The focus goes back to the text in the next frame; a field opened before that would be closed by it.
    await act(async () => undefined);
    await act(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
    return table;
  };
  const quantity = t('quantityOf', { name: 'Side plate' });
  let now: BomLine;
  let sent: unknown[];
  const editable = (answer: (patch: Partial<BomLine>) => Answer) =>
    handlers({
      [`GET ${BOM}/lines`]: () => [200, { items: [now] }],
      [`PATCH ${BOM}/lines/l1`]: async (r) => {
        const patch = (await r.json()) as Partial<BomLine>;
        sent.push([r.headers.get('If-Match'), patch]);
        return answer(patch);
      },
    });
  const accept = (patch: Partial<BomLine>): Answer => {
    now = { ...now, ...patch, version: now.version + 1 };
    return [200, now];
  };
  beforeEach(() => {
    now = line;
    sent = [];
  });

  it('saves only the changed field, and the next edit sends the new version', async () => {
    renderApp(`${BOM}?assembly=A-0100`, editable(accept));
    await edit(quantity, '9');
    const table = await edit(t('noteOf', { name: 'Side plate' }), 'Left and right');
    expect(await table.findByRole('button', { name: /: Left and right$/ })).toBeTruthy();
    expect(sent).toEqual([['"3"', { quantity: 9 }], ['"4"', { note: 'Left and right' }]]);
  });
  it('refuses a wrong quantity without sending it', async () => {
    renderApp(`${BOM}?assembly=A-0100`, editable(accept));
    const table = await edit(quantity, '0');
    expect(await screen.findByText(t('quantityInvalid'))).toBeTruthy();
    expect(table.getByRole('button', { name: `${quantity}: 2` })).toBeTruthy();
    expect(sent).toEqual([]);
  });
  it('shows the latest after a conflict and says what was not saved', async () => {
    renderApp(`${BOM}?assembly=A-0100`, editable(() => {
      now = { ...line, quantity: 5, version: 4 };
      return apiError(412, 'version_conflict');
    }));
    const table = await edit(quantity, '9');
    expect(await table.findByRole('button', { name: `${quantity}: 5` })).toBeTruthy();
    expect(await screen.findByText(i18n.t('changedMeanwhile'))).toBeTruthy();
    expect(screen.getByText(i18n.t('notSaved', { value: '9' }))).toBeTruthy();
  });
  it('sets spares by hand, keeping a material set before', async () => {
    renderApp(`${BOM}/totals`, handlers({
      [`GET ${BOM}/overrides`]: () => [200, { items: [{ targetKind: 'item', targetId: 'plate', materialId: 'al', spares: null, version: 6 }] }],
      [`PUT ${BOM}/overrides/item/plate`]: async (r) => {
        sent.push([r.headers.get('If-Match'), await r.json()]);
        return [200, {}];
      },
    }));
    await edit(t('sparesOf', { name: 'Side plate' }), '4');
    await waitFor(() => expect(sent).toEqual([['"6"', { materialId: 'al', spares: 4 }]]));
  });
  it('marks a material set for this BOM only', async () => {
    const of = (overrides: unknown[]) => handlers({
      [`GET ${BOM}/totals`]: () => [200, { ...totals, items: [{ ...totals.items[0], material: { id: 'al', name: 'Aluminium' } }] }],
      [`GET ${BOM}/overrides`]: () => [200, { items: overrides }],
    });
    const override = { targetKind: 'item', targetId: 'plate', version: 1 };
    renderApp(`${BOM}/totals`, of([{ ...override, materialId: 'al', spares: null }]));
    const cell = () => screen.getByText('Aluminium').closest('td');
    await waitFor(() => expect(cell()?.textContent).toContain(t('overridden')));
    cleanup();
    // An override of the spares says nothing about the material.
    renderApp(`${BOM}/totals`, of([{ ...override, materialId: null, spares: 2 }]));
    await screen.findByRole('button', { name: new RegExp(`^${t('sparesOf', { name: 'Side plate' })}`) });
    expect(cell()?.textContent).not.toContain(t('overridden'));
  });
  it('offers a reviewer the release but no editing', async () => {
    // What the built-in reviewer role grants: viewing and releasing.
    scopes = ['numbering:view', 'bom:view', 'bom:release', 'core:view'];
    renderApp(`${BOM}?assembly=A-0100`, handlers());
    const table = within(await screen.findByRole('table'));
    expect(screen.getByRole('button', { name: t('release') })).toBeTruthy();
    expect(screen.queryByRole('button', { name: t('addLine') })).toBeNull();
    expect(table.queryByRole('button', { name: new RegExp(quantity) })).toBeNull();
    expect(table.queryByRole('button', { name: /actions/i })).toBeNull();
  });
  it('offers no editing to a viewer', async () => {
    scopes = ['numbering:view', 'bom:view'];
    renderApp(`${BOM}?assembly=A-0100`, handlers());
    const table = within(await screen.findByRole('table'));
    expect(table.queryByRole('button', { name: new RegExp(quantity) })).toBeNull();
  });
});

it('categoryPath survives an unknown parent and a loop', () => {
  expect(categoryPath([{ id: 'a', name: 'A', parentId: 'gone' }], 'a')).toBe('A');
  expect(categoryPath([{ id: 'a', name: 'A', parentId: 'b' }, { id: 'b', name: 'B', parentId: 'a' }], 'a')).toBe('B / A');
  expect(categoryPath([], 'a')).toBeUndefined();
});

it.each(['1.0', '01', 'v1', '1.'])('there is no release page at %s', async (no) => {
  renderApp(`${BOM}/releases/${no}`, handlers());
  expect(await screen.findByText(i18n.t('notFound.title'))).toBeTruthy();
});

describe('a release', () => {
  const RELEASE = `${BOM}/releases/1`;
  const LINK = `${RELEASE}/share-link`;
  const snapshot = { lines: [], overrides: [], spareRules: [], items: [], purchased: [], totals };
  let release: Record<string, unknown>;
  beforeEach(() => {
    release = { id: 'r', releaseNo: '1', major: 1, minor: 0, label: 'Old', note: '', draftVersion: 5, warnings: [], releasedAt: '2026-01-02T00:00:00Z', version: 1, snapshot };
  });
  const link = (token: string | null): Answer => [200, { token, createdBy: { id: 'u', name: 'Ada' }, createdAt: '2026-01-02T00:00:00Z' }, { ETag: '"link-1"' }];
  const none = () => apiError(404, 'not_found');
  const open = (more: Handlers = {}) => renderApp(RELEASE, handlers({ [`GET ${RELEASE}`]: () => [200, release], [`GET ${LINK}`]: none, ...more }));

  it('is renamed with its own version, and the name can be emptied', async () => {
    let sent: unknown;
    open({
      [`PATCH ${RELEASE}`]: async (r) => {
        sent = { match: r.headers.get('If-Match'), body: await r.json() };
        release = { ...release, label: '', version: 2 };
        return [200, release];
      },
    });
    fireEvent.click(await screen.findByRole('button', { name: t('renameRelease') }));
    const d = within(await screen.findByRole('dialog'));
    fireEvent.change(d.getByLabelText(t('label')), { target: { value: '' } });
    fireEvent.click(d.getByRole('button', { name: i18n.t('actions.save') }));
    expect(await screen.findByRole('heading', { name: 'v1' })).toBeTruthy();
    expect(sent).toEqual({ match: '"1"', body: { label: '' } });
  });
  it('gets a share link, which is deleted by its own tag', async () => {
    let answer: Answer = none();
    let match: string | null = null;
    open({
      [`GET ${LINK}`]: () => answer,
      [`POST ${LINK}`]: () => (answer = link('to_ken-1')),
      [`DELETE ${LINK}`]: (r) => {
        match = r.headers.get('If-Match');
        answer = none();
        return [204, null];
      },
    });
    fireEvent.click(await screen.findByRole('button', { name: t('createShareLink') }));
    expect(await screen.findByText(`${window.location.origin}/shared/bom-releases/to_ken-1`)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: t('deleteShareLink') }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: i18n.t('actions.delete') }));
    expect(await screen.findByRole('button', { name: t('createShareLink') })).toBeTruthy();
    expect(match).toBe('"link-1"');
  });
  it('says that share links may be turned off', async () => {
    open({ [`POST ${LINK}`]: () => apiError(400, 'invalid_request') });
    fireEvent.click(await screen.findByRole('button', { name: t('createShareLink') }));
    expect(await screen.findByText(t('shareLinksOff'))).toBeTruthy();
  });
  it('can still lose a link the server cannot show', async () => {
    open({ [`GET ${LINK}`]: () => link(null) });
    expect(await screen.findByText(t('shareLinkHidden'))).toBeTruthy();
    expect(screen.getByRole('button', { name: t('deleteShareLink') })).toBeTruthy();
  });
  it('shows a viewer neither, and does not ask for the link', async () => {
    scopes = ['numbering:view', 'bom:view'];
    const asked = vi.fn(none);
    open({ [`GET ${LINK}`]: asked });
    expect(await screen.findByRole('heading', { name: 'v1 Old' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: t('renameRelease') })).toBeNull();
    expect(screen.queryByText(t('shareLink'))).toBeNull();
    expect(asked).not.toHaveBeenCalled();
  });
  it('in an archived organization lets those the server allows delete the link, and nobody create one', async () => {
    scopes = ['numbering:view', 'bom:view'];
    orgStatus = 'archived';
    open({ [`GET ${LINK}`]: () => link('to_ken-1') });
    expect(await screen.findByRole('button', { name: t('deleteShareLink') })).toBeTruthy();
    cleanup();
    const asked = vi.fn(() => apiError(403, 'forbidden'));
    open({ [`GET ${LINK}`]: asked });
    await waitFor(() => expect(asked).toHaveBeenCalled());
    expect(await screen.findByRole('heading', { name: 'v1 Old' })).toBeTruthy();
    expect(screen.queryByText(t('shareLink'))).toBeNull();
  });
  it('opens from its share link without sending who is asking', async () => {
    const auth: (string | null)[] = [];
    renderApp('/shared/bom-releases/to_ken-1', handlers({
      'GET /shared/bom-releases/to_ken-1': (r) => {
        auth.push(r.headers.get('Authorization'));
        return [200, { orgName: 'Alpha', projectKey: 'ab/26', projectName: 'Robot 26', release }];
      },
    }));
    expect(await screen.findByRole('heading', { name: 'v1 Old' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Robot 26' })).toBeTruthy();
    expect(screen.getAllByText('Side plate').length).toBeGreaterThan(0);
    expect(auth).toEqual([null]);
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
  });
  it('says when a share link does not work', async () => {
    renderApp('/shared/bom-releases/gone', handlers({ 'GET /shared/bom-releases/gone': none }));
    expect(await screen.findByText(t('sharedNotFound.title'))).toBeTruthy();
  });
});

it('says what syncing with partbook does, only where there is something to sync', async () => {
  const part = (kind: string) => ({ ...totals, purchased: [{ kind, id: 'x', name: 'Bearing', brand: 'NSK', model: '608', total: 1, spares: 0, required: 1, spareSource: 'none' }] });
  let answer = part('custom');
  let synced = 0;
  const more: Handlers = {
    [`GET ${BOM}/totals`]: () => [200, answer],
    [`POST ${BOM}/partbook-refresh`]: () => {
      synced++;
      return [200, { updated: 1 }];
    },
  };
  renderApp(`${BOM}/totals`, handlers(more));
  expect(await screen.findByText('Bearing')).toBeTruthy();
  expect(screen.queryByText(t('refreshHelp'))).toBeNull();
  cleanup();
  answer = part('partbook');
  renderApp(`${BOM}/totals`, handlers(more));
  expect(await screen.findByText(t('refreshHelp'))).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: t('refresh') }));
  await waitFor(() => expect(synced).toBe(1));
});

import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item, Scope } from '../../api/part-numbers/client';
import i18n from '../../i18n';
import { type Answer, apiError, renderApp, type Handlers } from '../../test/renderApp';

vi.mock('../../auth/useSession', async (original) => ({
  ...(await original<typeof import('../../auth/useSession')>()),
  useSession: () => ({ user: { name: 'Eva' }, signIn: vi.fn(), signOut: vi.fn() }),
}));
vi.mock('../../config', async (original) => ({ ...(await original<typeof import('../../config')>()), useRuntimeConfig: () => ({}) }));

beforeAll(() => i18n.changeLanguage('en'));
afterEach(() => vi.unstubAllGlobals());

const t = (key: string, o: Record<string, string> = {}) => i18n.t(`parts:${key}`, o);
const make = (id: string, parentId: string | null, type: Item['type'], code: string, name: string, more: Partial<Item> = {}): Item => ({
  id, parentId, type, code, name, projectKey: 'ab/26', scheme: 'xxyy', partNumber: `ab-26-${code}`, schemeData: {}, sourceId: null, material: null,
  revision: null, description: '', status: 'active', folderPath: '', createdAt: '2026-01-02T00:00:00Z', updatedAt: '2026-01-02T00:00:00Z', version: 1, ...more,
});

let items: Item[];
let scopes: Scope[];
beforeEach(() => {
  scopes = ['numbering:view', 'numbering:edit', 'numbering:admin'];
  items = [
    make('top', null, 'assembly', 'A-0000', 'Robot'),
    make('drive', 'top', 'assembly', 'A-0100', 'Drivetrain', { folderPath: 'ab-26-A-0100', version: 4 }),
    make('arm', 'top', 'assembly', 'A-0200', 'Arm'),
    make('plate', 'drive', 'part', 'P-0101', 'Side plate', { version: 7, revision: 2 }),
    make('old', 'drive', 'part', 'P-0102', 'Old bracket', { status: 'obsolete' }),
  ];
});

const handlers = (more: Handlers = {}): Handlers => ({
  'GET /projects/ab/26': () => [200, { id: 'p', orgKey: 'ab', orgName: 'Alpha', key: '26', name: 'Robot 26', prefix: 'ab-26', visibility: 'private', myScopes: scopes }],
  'GET /projects/ab/26/items': () => [200, { items }],
  'GET /materials': () => [200, { items: [] }],
  ...more,
});
const names = () => screen.getAllByRole('link').map((l) => l.textContent);

describe('item tree', () => {
  it('hides obsolete items and offers no changes to a viewer', async () => {
    scopes = ['numbering:view'];
    renderApp('/projects/ab/26', handlers());
    await screen.findAllByRole('link', { name: 'Side plate' });
    expect(names()).not.toContain('Old bracket');
    expect(screen.queryByRole('button', { name: t('create') })).toBeNull();
  });
});

describe('one material for many parts', () => {
  it('sends each part its version, and keeps the ones that failed selected', async () => {
    items.push(make('frame', 'drive', 'multibody', 'M-0103', 'Frame', { version: 5, material: { id: 'al', name: 'Aluminium' } }), make('rail', 'drive', 'part', 'P-0104', 'Rail', { version: 2 }));
    const sent: unknown[] = [];
    const patch = (id: string, fail?: Answer) => async (r: Request): Promise<Answer> => {
      sent.push([id, r.headers.get('If-Match'), await r.json()]);
      if (fail) return fail;
      items = items.map((i) => (i.id === id ? { ...i, version: i.version + 1, material: { id: 'al', name: 'Aluminium' } } : i));
      return [200, items.find((i) => i.id === id)];
    };
    renderApp('/projects/ab/26/parts', handlers({
      'GET /materials': () => [200, { items: [{ id: 'al', name: 'Aluminium', status: 'active', sortOrder: 1, version: 1 }] }],
      'PATCH /items/plate': patch('plate'),
      'PATCH /items/rail': patch('rail', apiError(412, 'version_conflict')),
    }));
    await screen.findAllByRole('link', { name: 'Side plate' });
    const boxes = screen.getAllByRole('checkbox').filter((b) => b.closest('table'));
    // All of them, the two parts and the multibody part; assemblies have no material.
    expect(boxes).toHaveLength(4);
    fireEvent.click(boxes[0]!);
    const select = await screen.findByRole('combobox', { name: t('setMaterial') });
    await within(select).findByRole('option', { name: 'Aluminium' });
    fireEvent.change(select, { target: { value: 'al' } });
    fireEvent.click(screen.getByRole('button', { name: t('apply') }));
    expect(await screen.findByText(i18n.t('parts:materialNotSet', { count: 1 }))).toBeTruthy();
    // The multibody part has that material already.
    expect(sent).toHaveLength(2);
    expect(sent).toEqual(expect.arrayContaining([['plate', '"7"', { materialId: 'al' }], ['rail', '"2"', { materialId: 'al' }]]));
    const checked = screen.getAllByRole('checkbox').filter((b) => b.closest('tbody') && (b as HTMLInputElement).checked);
    expect(checked.map((b) => b.closest('tr')?.textContent)).toEqual([expect.stringContaining('Rail')]);
  });

  it('offers no selection to a viewer', async () => {
    scopes = ['numbering:view'];
    renderApp('/projects/ab/26/parts', handlers());
    await screen.findAllByRole('link', { name: 'Side plate' });
    expect(screen.queryAllByRole('checkbox').filter((b) => b.closest('table'))).toHaveLength(0);
  });
});

describe('part number lookup', () => {
  it('opens the item and says when the number is an old one', async () => {
    renderApp('/pn/zz-1-P-0101', handlers({ 'GET /part-numbers/zz-1-P-0101': () => [200, { ...items[3], matchedAlias: true }] }));
    expect(await screen.findByText(t('oldNumber', { old: 'zz-1-P-0101', now: 'ab-26-P-0101' }))).toBeTruthy();
  });
});

describe('part of a part number', () => {
  const project = (key: string) => ({ id: key, orgKey: 'ab', orgName: 'Alpha', key, name: `Robot ${key}`, prefix: `ab-${key}`, visibility: 'private', myScopes: scopes });
  const search = (more: Handlers = {}) => handlers({
    'GET /projects': () => [200, { items: [project('26'), project('27')], nextCursor: null }],
    'GET /projects/ab/27/items': () => [200, { items: [make('other', null, 'part', 'P-0101', 'Other plate', { projectKey: 'ab/27', partNumber: 'ab-27-P-0101' })] }],
    'GET /part-numbers/p-01': () => apiError(404, 'not_found'),
    'GET /part-numbers/zz': () => apiError(404, 'not_found'),
    ...more,
  });

  it('lists what contains it in every visible project, and lets the user correct it', async () => {
    renderApp('/pn/p-01', search());
    const link = await screen.findByRole('link', { name: 'Other plate' });
    expect(link.getAttribute('href')).toBe('/projects/ab/27/parts/P-0101');
    expect(screen.getByRole('link', { name: 'Side plate' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Drivetrain' })).toBeNull();
    const field = screen.getByRole('textbox') as HTMLInputElement;
    expect(field.value).toBe('p-01');
    fireEvent.change(field, { target: { value: 'zz' } });
    fireEvent.submit(field.form!);
    expect(await screen.findByText(t('searchNone', { text: 'zz' }))).toBeTruthy();
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('zz');
  });

  it('still lists the rest when one project cannot be read', async () => {
    renderApp('/pn/p-01', search({ 'GET /projects/ab/27/items': () => apiError(403, 'forbidden') }));
    expect(await screen.findByRole('link', { name: 'Side plate' })).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
  });
});

describe('item page', () => {
  it('shows only the actions the scopes allow', async () => {
    scopes = ['numbering:view', 'numbering:edit'];
    renderApp('/projects/ab/26/parts/P-0101', handlers());
    expect(await screen.findByRole('button', { name: t('editShort') })).toBeTruthy();
    // A part cannot move, and an editor cannot mark it obsolete.
    expect(screen.queryByRole('button', { name: t('more') })).toBeNull();
  });

  it('sends If-Match, and after a 412 saves only from the latest data', async () => {
    const sent: { match: string | null; body: unknown }[] = [];
    renderApp('/projects/ab/26/parts/P-0101', handlers({
      'PATCH /items/plate': async (r) => {
        sent.push({ match: r.headers.get('If-Match'), body: await r.json() });
        if (sent.length === 1) {
          items = items.map((i) => (i.id === 'plate' ? { ...i, name: 'Renamed elsewhere', version: 8 } : i));
          return apiError(412, 'version_conflict');
        }
        return [200, { ...items[3], version: 9 }];
      },
    }));
    fireEvent.click(await screen.findByRole('button', { name: t('editShort') }));
    const dialog = within(await screen.findByRole('dialog'));
    const name = () => dialog.getByLabelText(new RegExp(`^${t('name')}`)) as HTMLInputElement;
    fireEvent.change(name(), { target: { value: 'Mine' } });
    fireEvent.click(dialog.getByRole('button', { name: i18n.t('actions.save') }));
    fireEvent.click(await dialog.findByRole('button', { name: i18n.t('actions.loadLatest') }));
    await waitFor(() => expect(name().value).toBe('Renamed elsewhere'));
    fireEvent.change(name(), { target: { value: 'Mine again' } });
    fireEvent.click(dialog.getByRole('button', { name: i18n.t('actions.save') }));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent).toEqual([{ match: '"7"', body: { name: 'Mine' } }, { match: '"8"', body: { name: 'Mine again' } }]);
  });

  it('adds parts made from a multibody part, one after another', async () => {
    items.push(make('frame', 'drive', 'multibody', 'M-0103', 'Frame'));
    const sent: unknown[] = [];
    renderApp('/projects/ab/26/parts/M-0103', handlers({
      'POST /projects/ab/26/items': async (r) => {
        const input = (await r.json()) as Partial<Item>;
        sent.push(input);
        const made = make(`new${sent.length}`, 'drive', 'part', `P-010${3 + sent.length}`, input.name!, { sourceId: 'frame' });
        items = [...items, made];
        return [201, made];
      },
    }));
    for (const name of ['Left rail', 'Right rail']) {
      fireEvent.click(await screen.findByRole('button', { name: t('addMade') }));
      const box = await screen.findByRole('dialog');
      const dialog = within(box);
      expect(dialog.queryByLabelText(new RegExp(`^${t('type.label')}`))).toBeNull();
      const input = dialog.getByLabelText(new RegExp(`^${t('name')}`)) as HTMLInputElement;
      expect(input.value).toBe('');
      fireEvent.change(input, { target: { value: name } });
      fireEvent.click(dialog.getByRole('button', { name: t('createSubmit') }));
      expect(await screen.findByRole('link', { name })).toBeTruthy();
      await waitFor(() => expect(box.getAttribute('data-state')).toBe('closed'));
    }
    expect(sent).toEqual(['Left rail', 'Right rail'].map((name) => ({ type: 'part', parentId: 'drive', name, description: '', sourceId: 'frame' })));
  });

  it('offers no obsolete source, except the one the part already has', async () => {
    items.push(make('used', 'drive', 'multibody', 'M-0103', 'Frame'));
    items.push(make('gone', 'drive', 'multibody', 'M-0104', 'Old frame', { status: 'obsolete' }));
    items.push(make('rail', 'drive', 'part', 'P-0105', 'Rail', { sourceId: 'gone' }));
    const choices = async (code: string) => {
      renderApp(`/projects/ab/26/parts/${code}`, handlers());
      fireEvent.click(await screen.findByRole('button', { name: t('editShort') }));
      const select = within(await screen.findByRole('dialog')).getByLabelText(t('source')) as HTMLSelectElement;
      const labels = [...select.options].map((o) => o.text);
      cleanup();
      return labels;
    };
    expect(await choices('P-0101')).toEqual([t('noSource'), 'ab-26-M-0103 Frame']);
    expect(await choices('P-0105')).toEqual([t('noSource'), 'ab-26-M-0103 Frame', t('obsoleteSource', { name: 'ab-26-M-0104 Old frame' })]);
  });

  it('puts a field error of the server on its field', async () => {
    renderApp('/projects/ab/26/parts/P-0101', handlers({
      'PATCH /items/plate': () => apiError(400, 'invalid_request', { fields: [{ field: 'revision', code: 'out_of_range', message: 'x' }] }),
    }));
    fireEvent.click(await screen.findByRole('button', { name: t('editShort') }));
    const dialog = within(await screen.findByRole('dialog'));
    const revision = dialog.getByLabelText(t('revision'));
    fireEvent.change(revision, { target: { value: '5' } });
    fireEvent.click(dialog.getByRole('button', { name: i18n.t('actions.save') }));
    expect(await dialog.findByText(i18n.t('fieldCodes.out_of_range'))).toBeTruthy();
    expect(revision.getAttribute('aria-invalid')).toBe('true');
  });
});

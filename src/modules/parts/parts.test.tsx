import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item, Scope } from '../../api/part-numbers/client';
import i18n from '../../i18n';
import { apiError, renderApp, type Handlers } from '../../test/renderApp';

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

describe('part number lookup', () => {
  it('opens the item and says when the number is an old one', async () => {
    renderApp('/pn/zz-1-P-0101', handlers({ 'GET /part-numbers/zz-1-P-0101': () => [200, { ...items[3], matchedAlias: true }] }));
    expect(await screen.findByText(t('oldNumber', { old: 'zz-1-P-0101', now: 'ab-26-P-0101' }))).toBeTruthy();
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

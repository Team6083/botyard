import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Scope } from '../../api/work-orders/client';
import type { CurrentSession } from '../../auth/useSession';
import i18n from '../../i18n';
import { apiError, renderApp, type Handlers } from '../../test/renderApp';

const session = vi.hoisted(() => ({ user: null as CurrentSession['user'], signIn: vi.fn(), signOut: vi.fn(), rejected: false }));
vi.mock('../../auth/useSession', async (original) => ({ ...(await original<typeof import('../../auth/useSession')>()), useSession: () => session, useRejected: () => session.rejected }));
vi.mock('../../config', async (original) => ({ ...(await original<typeof import('../../config')>()), useRuntimeConfig: () => ({}) }));

beforeAll(() => i18n.changeLanguage('en'));
afterEach(() => vi.unstubAllGlobals());

const t = (key: string, o: Record<string, string | number> = {}) => i18n.t(`work-orders:${key}`, o);
const eva = { id: 'eva', name: 'Eva' };
const laser = { id: 'p1', name: 'Laser cutting', status: 'active', sortOrder: 0, version: 1 };
let scopes: Scope[];
let allowed: boolean;
let workOrder: Record<string, unknown>;
beforeEach(() => {
  session.user = { name: 'Eva' } as CurrentSession['user'];
  session.rejected = false;
  scopes = ['work_orders:view', 'work_orders:create'];
  allowed = true;
  workOrder = {
    id: 'w1', no: 12, workshop: 'main', order: { id: 'o1', no: 5, title: 'Spares' }, status: 'in_progress', statusReason: '', closedShort: false, overdue: true, priority: 'high', fulfillment: 'in_house',
    source: { system: 'manual' }, part: { name: 'Side plate', partNumber: '', revision: '', material: '', fileLocation: '' }, quantity: 4, dueDate: '2026-01-05', note: '', process: { id: 'p1', name: 'Laser cutting' },
    stockSpec: '', stockSource: '', machine: '', assignee: null, requester: eva, createdAt: '2026-01-01T08:00:00Z', version: 7,
    counts: { produced: 2, passed: 0, rework: 0, scrapped: 0, awaitingInspection: 2, remaining: 2 },
  };
});
const W = 'work-orders ';
const handlers = (more: Handlers = {}): Handlers => ({
  'GET /me': () => [200, { sub: 'u', name: 'Eva', email: '', roles: [], isAdmin: false, allowed: true }],
  'GET /projects': () => [200, { items: [] }],
  [`${W}GET /me`]: () => [200, { sub: 'eva', name: 'Eva', email: '', roles: [], isAdmin: false, allowed }],
  [`${W}GET /workshops`]: () => [200, { items: [{ key: 'main', name: 'Workshop', isDefault: true, stockPartsEnabled: false, myRoles: [], myScopes: scopes }] }],
  [`${W}GET /workshops/main/processes`]: () => [200, { items: [laser, { ...laser, id: 'p2', name: 'Old saw', status: 'retired' }] }],
  [`${W}GET /work-orders`]: () => [200, { items: [workOrder] }],
  [`${W}GET /work-orders/w1`]: () => [200, workOrder],
  [`${W}GET /work-orders/w1/records`]: () => [200, { items: [] }],
  [`${W}GET /work-orders/w1/events`]: () => [200, { items: [] }],
  ...more,
});
const render = (path: string, more: Handlers = {}) => renderApp(path, handlers(more), { workOrders: true });
const dialog = async () => within(await screen.findByRole('dialog'));
const type = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });

describe('getting in', () => {
  it('has no work orders without the service', async () => {
    renderApp('/work-orders', handlers());
    expect(await screen.findByText(i18n.t('notFound.title'))).toBeTruthy();
    expect(screen.queryByRole('link', { name: t('nav') })).toBeNull();
  });
  it('shows the no-access page to people who may not use them', async () => {
    allowed = false;
    render('/work-orders');
    expect((await within(await screen.findByRole('main')).findAllByRole('button', { name: i18n.t('auth.signOut') })).length).toBeGreaterThan(0);
  });
  it('stops at a refused sign-in, in its own pages only', async () => {
    session.rejected = true;
    render('/work-orders');
    expect(await screen.findByText(i18n.t('auth.rejected.title'))).toBeTruthy();
    expect(screen.getAllByRole('link', { name: t('nav') }).length).toBeGreaterThan(0);
  });
});

describe('the list', () => {
  it('asks for unfinished work and applies the filters of the address', async () => {
    const asked = vi.fn();
    render('/work-orders?people=assigned&sort=due', { [`${W}GET /work-orders`]: (r) => (asked(new URL(r.url).searchParams), [200, { items: [workOrder] }]) });
    expect(await screen.findByRole('link', { name: 'WO-12 Side plate' })).toBeTruthy();
    const query = asked.mock.calls[0]![0] as URLSearchParams;
    expect(Object.fromEntries(query)).toMatchObject({ status: 'submitted,returned,accepted,in_progress', assignee: 'me', sort: 'due' });
  });
});

describe('a work order', () => {
  it('offers someone without a role nothing to do', async () => {
    render('/work-orders/w1');
    expect(await screen.findByRole('heading', { name: 'WO-12 Side plate' })).toBeTruthy();
    for (const name of ['action.produce', 'action.inspect', 'more']) expect(screen.queryByRole('button', { name: t(name) })).toBeNull();
    expect(screen.queryByRole('button', { name: i18n.t('actions.edit') })).toBeNull();
  });
  it('reports an inspection, but not of more than there is to inspect', async () => {
    scopes.push('work_orders:inspect');
    const sent = vi.fn();
    render('/work-orders/w1', {
      [`${W}POST /work-orders/w1/records`]: async (r) => {
        sent(await r.json());
        return [201, { id: 'r1', kind: 'inspection', workOrder }];
      },
    });
    fireEvent.click(await screen.findByRole('button', { name: t('action.inspect') }));
    const d = await dialog();
    type(d.getByLabelText(new RegExp(t('counts.rework'))), '1');
    fireEvent.click(d.getByRole('button', { name: t('action.inspect') }));
    expect(await d.findByText(t('errors.exceeds_awaiting'))).toBeTruthy();
    type(d.getByLabelText(new RegExp(t('counts.passed'))), '1');
    fireEvent.click(d.getByRole('button', { name: t('action.inspect') }));
    await waitFor(() => expect(sent).toHaveBeenCalledWith({ kind: 'inspection', passed: 1, rework: 1, scrapped: 0, note: '' }));
  });
  it('accepts with the version it read and only what was changed', async () => {
    scopes.push('work_orders:manage');
    Object.assign(workOrder, { status: 'submitted' });
    const sent = vi.fn();
    render('/work-orders/w1', {
      [`${W}GET /users`]: () => [200, { items: [] }],
      [`${W}POST /work-orders/w1/accept`]: async (r) => {
        sent(r.headers.get('If-Match'), await r.json());
        return [200, { ...workOrder, status: 'accepted', version: 8 }];
      },
    });
    fireEvent.click(await screen.findByRole('button', { name: t('action.accept') }));
    const d = await dialog();
    type(d.getByLabelText(t('machine')), 'Laser 1');
    fireEvent.click(d.getByRole('button', { name: t('action.accept') }));
    await waitFor(() => expect(sent).toHaveBeenCalledWith('"7"', { machine: 'Laser 1' }));
  });
  it('shows history in words, and what it does not know as it is', async () => {
    const event = (id: string, action: string, changes: unknown[]) => ({ id, action, actor: eva, at: '2026-01-01T08:00:00Z', automatic: false, changes });
    render('/work-orders/w1', {
      [`${W}GET /work-orders/w1/events`]: () => [200, { items: [
        event('e2', 'teleport', [{ field: 'warp', from: 1, to: 2 }]),
        event('e1', 'update', [{ field: 'processId', from: null, to: 'p2' }, { field: 'assigneeId', from: 'eva', to: 'gone' }, { field: 'part.name', from: 'Plate', to: 'Side plate' }]),
      ] }],
    });
    expect(await screen.findByText('teleport')).toBeTruthy();
    expect(screen.getByText('warp: 1 → 2')).toBeTruthy();
    expect(await screen.findByText('Process: Old saw')).toBeTruthy();
    expect(screen.getByText('Assigned to: Eva → someone else')).toBeTruthy();
    expect(screen.getByText('Part name: Plate → Side plate')).toBeTruthy();
  });
});

describe('a new order', () => {
  it('puts the errors of the server at the item they belong to', async () => {
    render('/work-orders/new', {
      [`${W}POST /orders`]: () => apiError(400, 'invalid_request', { fields: [{ field: 'items[1].quantity', code: 'out_of_range' }] }),
    });
    type(await screen.findByLabelText(new RegExp(t('orderTitle'))), 'Spares');
    fireEvent.click(screen.getByRole('button', { name: t('addItem') }));
    const item = (no: number) => within(screen.getByRole('group', { name: t('itemNo', { no }) }));
    for (const no of [1, 2]) type(item(no).getByLabelText(new RegExp(t('partName'))), `Part ${no}`);
    fireEvent.click(screen.getByRole('button', { name: t('submitOrder') }));
    await waitFor(() => expect(item(2).getByLabelText(new RegExp(`^${t('quantity')}`)).getAttribute('aria-invalid')).toBe('true'));
    expect(item(1).getByLabelText(new RegExp(`^${t('quantity')}`)).getAttribute('aria-invalid')).toBeNull();
  });
  it('marks the items whose process was retired meanwhile', async () => {
    render('/work-orders/new', { [`${W}POST /orders`]: () => apiError(409, 'process_unavailable', { items: [{ index: 0 }] }) });
    type(await screen.findByLabelText(new RegExp(t('orderTitle'))), 'Spares');
    type(screen.getByLabelText(new RegExp(t('partName'))), 'Plate');
    fireEvent.click(screen.getByRole('button', { name: t('submitOrder') }));
    await waitFor(() => expect(within(screen.getByRole('group', { name: t('itemNo', { no: 1 }) })).getByText(t('errors.process_unavailable'))).toBeTruthy());
  });
});

describe('settings', () => {
  it('shows only the part someone may change', async () => {
    scopes.push('workshop:manage_settings');
    render('/work-orders/settings');
    expect(await screen.findByRole('button', { name: t('newProcess') })).toBeTruthy();
    expect(screen.queryByRole('button', { name: i18n.t('projects:addAccess') })).toBeNull();
  });
  it('is not there for others', async () => {
    render('/work-orders/settings');
    expect(await screen.findByText(i18n.t('notFound.title'))).toBeTruthy();
  });
});

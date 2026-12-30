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
    const queries = asked.mock.calls.map(([q]) => Object.fromEntries(q as URLSearchParams));
    expect(queries).toContainEqual(expect.objectContaining({ status: 'submitted,returned,accepted,in_progress', assignee: 'me', sort: 'due' }));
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

const project = { id: 'pr1', orgKey: 'ab', orgName: 'Alpha Bots', orgStatus: 'active', key: '26', name: 'Robot 26', prefix: 'ab-26', myScopes: [] };
const item = { id: 'i1', type: 'part', status: 'active', partNumber: 'ab-26-P-0401', name: 'Bearing block', revision: 2, material: { id: 'm1', name: 'PC' }, folderPath: 'ab-26-A-0400' };
const required = (key: string) => new RegExp(`^${t(key)}`);
const pickOption = async (box: HTMLElement, text: string, option: RegExp) => {
  box.focus();
  type(box, text);
  const found = await screen.findByRole('option', { name: option });
  fireEvent.pointerMove(found);
  fireEvent.click(found);
  await waitFor(() => expect((box as HTMLInputElement).value).toMatch(option));
};

describe('views', () => {
  const lists = (by: (q: URLSearchParams) => unknown[]) => ({ [`${W}GET /work-orders`]: (r: Request): [number, unknown] => [200, { items: by(new URL(r.url).searchParams) }] });
  it('opens with the work assigned to the user, and counts it in the navigation', async () => {
    Object.assign(workOrder, { status: 'accepted', assignee: eva });
    scopes.push('work_orders:produce');
    const started = vi.fn();
    render('/work-orders', {
      ...lists((q) => (q.get('assignee') === 'me' ? [workOrder] : [])),
      [`${W}POST /work-orders/w1/start`]: (r) => (started(r.headers.get('If-Match')), [200, { ...workOrder, status: 'in_progress' }]),
    });
    expect((await screen.findByRole('link', { name: new RegExp(t('views.mine')) })).getAttribute('aria-current')).toBe('page');
    expect((await screen.findAllByRole('link', { name: new RegExp(t('assignedCount', { count: 1 })) })).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: new RegExp(t('views.review')) })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: t('action.start') }));
    await waitFor(() => expect(started).toHaveBeenCalledWith('"7"'));
  });
  const second = () => ({ ...workOrder, id: 'w2', no: 13, version: 3 });
  const pickBoth = async () => {
    for (const no of [12, 13]) {
      const box = () => within(screen.getByRole('row', { name: new RegExp(`WO-${no} `) })).getByRole<HTMLInputElement>('checkbox');
      fireEvent.click(box());
      await waitFor(() => expect(box().checked).toBe(true));
    }
  };
  it('tells an assignee without the role why they cannot start', async () => {
    Object.assign(workOrder, { status: 'accepted', assignee: eva });
    render('/work-orders?view=mine');
    expect(await screen.findByText(t('needsMaker'))).toBeTruthy();
    expect(screen.queryByRole('button', { name: t('action.start') })).toBeNull();
  });
  it('tells managers with work of their own what waits for review', async () => {
    scopes.push('work_orders:manage', 'work_orders:produce');
    Object.assign(workOrder, { status: 'accepted', assignee: eva });
    const waiting = [{ ...second(), status: 'submitted' }, { ...second(), id: 'w3', no: 14, status: 'submitted' }];
    render('/work-orders', lists((q) => (q.get('status') === 'submitted' ? waiting : q.get('assignee') === 'me' ? [workOrder] : [])));
    expect(await screen.findByText(t('reviewWaiting', { count: 2 }))).toBeTruthy();
    const both = `${t('assignedCount', { count: 1 })}${t('separator')}${t('reviewCount', { count: 2 })}`;
    expect((await screen.findAllByRole('link', { name: new RegExp(both) })).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('link', { name: t('goReview') }));
    expect(await screen.findByRole('link', { name: /^WO-14 / })).toBeTruthy();
    expect(screen.queryByText(t('reviewWaiting', { count: 2 }))).toBeNull();
  });
  it('shows inspectors what others made, and counts their own work once', async () => {
    scopes.push('work_orders:inspect');
    const own = { ...workOrder, assignee: eva };
    const others = { ...second(), assignee: { id: 'max', name: 'Max' } };
    const made = { ...second(), id: 'w3', no: 14, counts: { ...(workOrder.counts as object), awaitingInspection: 0 } };
    render('/work-orders', lists((q) => (q.get('assignee') === 'me' ? [own] : q.get('status') === 'in_progress' ? [own, others, made] : [])));
    expect(await screen.findByText(t('inspectWaiting', { count: 1 }))).toBeTruthy();
    const both = `${t('assignedCount', { count: 1 })}${t('separator')}${t('inspectCount', { count: 1 })}`;
    expect((await screen.findAllByRole('link', { name: new RegExp(both) })).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('link', { name: t('goInspect') }));
    const row = within(await screen.findByRole('row', { name: /WO-13 / }));
    expect(row.getByText('Max')).toBeTruthy();
    expect(row.getByRole('button', { name: t('action.inspect') })).toBeTruthy();
    expect(screen.getByRole('link', { name: /^WO-12 / })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /^WO-14 / })).toBeNull();
  });
  it('shows managers what to review, and accepts several together or none, saying which are in the way', async () => {
    scopes.push('work_orders:manage');
    Object.assign(workOrder, { status: 'submitted', note: 'Deburr the edges' });
    const sent = vi.fn();
    let refuse = true;
    render('/work-orders', {
      ...lists((q) => (q.get('status') === 'submitted' ? [workOrder, second()] : [])),
      [`${W}GET /users`]: () => [200, { items: [] }],
      [`${W}POST /work-orders/batch-accept`]: async (r) => {
        sent(await r.json());
        return refuse ? apiError(412, 'version_conflict', { items: [{ id: 'w2', code: 'version_conflict' }] }) : [200, { items: [workOrder, second()] }];
      },
    });
    expect((await screen.findAllByText('Deburr the edges')).length).toBe(2);
    expect(screen.getByRole('link', { name: '#5 Spares' })).toBeTruthy();
    await pickBoth();
    fireEvent.click(screen.getByRole('button', { name: t('batch.acceptCount', { count: 2 }) }));
    const d = await dialog();
    await d.findByRole('option', { name: 'Laser cutting' });
    type(d.getByLabelText(t('process')), 'p1');
    fireEvent.click(d.getByRole('button', { name: t('action.accept') }));
    expect(await d.findByText(t('batch.nothingSavedAgain'))).toBeTruthy();
    expect(sent).toHaveBeenCalledWith({ items: [{ id: 'w1', version: 7 }, { id: 'w2', version: 3 }], set: { processId: 'p1' } });
    expect(d.getByText(new RegExp('^WO-13 '))).toBeTruthy();
    expect(d.queryByText(new RegExp('^WO-12 '))).toBeNull();
    refuse = false;
    fireEvent.click(d.getByRole('button', { name: t('action.accept') }));
    expect(await screen.findByText(t('batch.accepted', { count: 2 }))).toBeTruthy();
  });
  it('arranges accepted work that nobody has, by what can be made together, on request all that was not started', async () => {
    scopes.push('work_orders:manage');
    Object.assign(workOrder, { status: 'accepted' });
    const asked = vi.fn();
    const group = { process: { id: 'p1', name: 'Laser cutting' }, stockKey: 'text:3 mm pc', stockPartId: null, stockSpec: '3 mm PC', workOrderCount: 7, remaining: 9, unassignedCount: 7, overdueCount: 0, earliestDueDate: null };
    render('/work-orders?view=plan&group=process', {
      ...lists((q) => (asked(Object.fromEntries(q)), [workOrder])),
      [`${W}GET /work-order-groups`]: () => [200, { items: [group] }],
    });
    expect(await screen.findByText(t('groupCount', { name: 'Laser cutting', count: 1 }))).toBeTruthy();
    expect(asked).toHaveBeenCalledWith(expect.objectContaining({ status: 'accepted', assignee: 'none', sort: 'urgent' }));
    expect(screen.getByRole('button', { name: t('batch.plan') })).toBeTruthy();
    const askedForAll = () => asked.mock.calls.some(([q]) => q.status === 'accepted' && !q.assignee);
    expect(askedForAll()).toBe(false);
    await screen.findByRole('option', { name: 'Laser cutting · 3 mm PC (7)' });
    type(screen.getByLabelText(t('together')), 'p1 text:3 mm pc');
    await waitFor(() => expect(asked).toHaveBeenCalledWith(expect.objectContaining({ assignee: 'none', processId: 'p1', stockKey: 'text:3 mm pc' })));
    type(screen.getByLabelText(t('planShow.label')), 'all');
    await waitFor(() => expect(askedForAll()).toBe(true));
  });
  it('shows how much someone has to do before giving them more', async () => {
    scopes.push('work_orders:manage');
    Object.assign(workOrder, { status: 'accepted', assignee: eva });
    render('/work-orders/w1', {
      [`${W}GET /users`]: () => [200, { items: [] }],
      [`${W}GET /assignee-workload`]: () => [200, { items: [{ assignee: eva, acceptedCount: 2, inProgressCount: 1, overdueCount: 1, remaining: 12 }], unassigned: { acceptedCount: 0, inProgressCount: 0, overdueCount: 0, remaining: 0 } }],
    });
    fireEvent.click(await screen.findByRole('button', { name: i18n.t('actions.edit') }));
    expect(await (await dialog()).findByText(t('workload', { count: 3, remaining: 12, overdue: 1 }))).toBeTruthy();
  });
});

describe('a new order', () => {
  it('takes a part with its data from a project, and stock from what was used before', async () => {
    const sent = vi.fn();
    Object.assign(workOrder, { stockSpec: '3 mm PC sheet' });
    render('/work-orders/new', {
      'GET /projects': () => [200, { items: [project] }],
      'GET /projects/ab/26/items': () => [200, { items: [item, { ...item, id: 'i0', type: 'assembly', name: 'Drive' }, { ...item, id: 'i2', name: 'Bearing old', status: 'obsolete' }] }],
      [`${W}POST /orders`]: async (r) => (sent(await r.json()), apiError(503, 'busy')),
    });
    type(await screen.findByLabelText(required('orderTitle')), 'Spares');
    await screen.findByRole('option', { name: 'Alpha Bots / Robot 26' });
    type(screen.getByLabelText(required('project')), 'pr1');
    await waitFor(() => expect(screen.getByRole('combobox', { name: required('part') })).toBeTruthy());
    await pickOption(screen.getByRole('combobox', { name: required('part') }), 'Bear', /Bearing block/);
    expect(await screen.findByText(/PC · ab-26-A-0400/)).toBeTruthy();
    await screen.findByRole('option', { name: '3 mm PC sheet' });
    type(screen.getByLabelText(t('stockSpec')), '3 mm PC sheet');
    fireEvent.click(screen.getByRole('button', { name: t('submitOrder') }));
    await waitFor(() => expect(sent).toHaveBeenCalledWith({
      title: 'Spares',
      items: [{ part: { name: 'Bearing block', partNumber: 'ab-26-P-0401', revision: '2', material: 'PC', fileLocation: 'ab-26-A-0400' }, quantity: 1, dueDate: null, note: '', processId: null, stockSpec: '3 mm PC sheet', stockSource: '' }],
    }));
  });
  it('asks for a project before a part', async () => {
    render('/work-orders/new', { 'GET /projects': () => [200, { items: [project] }] });
    await screen.findByRole('option', { name: 'Alpha Bots / Robot 26' });
    fireEvent.click(screen.getByRole('button', { name: t('submitOrder') }));
    await waitFor(() => expect(screen.getByLabelText(required('project')).getAttribute('aria-invalid')).toBe('true'));
  });
  describe('where the workshop has a parts catalog', () => {
    const catalog = (sent: (body: unknown) => void): Handlers => ({
      [`${W}GET /workshops`]: () => [200, { items: [{ key: 'main', name: 'Workshop', isDefault: true, stockPartsEnabled: true, myRoles: [], myScopes: scopes }] }],
      [`${W}GET /stock-parts`]: (r) => [200, { items: new URL(r.url).searchParams.get('query') === 'pc' ? [{ id: 's1', name: 'PC sheet 3 mm', description: 'Clear' }] : [] }],
      [`${W}GET /stock-specs`]: () => [200, { items: [{ stockKey: 'text:pvc', stockSpec: 'PVC tube' }] }],
      [`${W}POST /orders`]: async (r) => (sent(await r.json()), apiError(409, 'stock_unavailable')),
    });
    const fill = async () => {
      type(await screen.findByLabelText(required('orderTitle')), 'Spares');
      type(await screen.findByLabelText(required('partName')), 'Plate');
    };
    it('sends the id of the stock part and no text', async () => {
      const sent = vi.fn();
      render('/work-orders/new', catalog(sent));
      await fill();
      await pickOption(screen.getByRole('combobox', { name: t('stockSpec') }), 'pc', /PC sheet 3 mm/);
      fireEvent.click(screen.getByRole('button', { name: t('submitOrder') }));
      await waitFor(() => expect(sent).toHaveBeenCalled());
      const [line] = (sent.mock.calls[0]![0] as { items: Record<string, unknown>[] }).items;
      expect(line).toMatchObject({ stockPartId: 's1' });
      expect(line).not.toHaveProperty('stockSpec');
      expect(await screen.findByText(t('errors.stock_unavailable'))).toBeTruthy();
    });
    it('takes stock in words, with earlier wordings as suggestions', async () => {
      const sent = vi.fn();
      render('/work-orders/new', catalog(sent));
      await fill();
      fireEvent.click(screen.getByRole('button', { name: t('stockTypeInstead') }));
      await waitFor(() => expect(document.querySelector('datalist option')?.getAttribute('value')).toBe('PVC tube'));
      type(screen.getByLabelText(t('stockSpec')), 'PVC tube');
      fireEvent.click(screen.getByRole('button', { name: t('submitOrder') }));
      await waitFor(() => expect(sent).toHaveBeenCalled());
      const [line] = (sent.mock.calls[0]![0] as { items: Record<string, unknown>[] }).items;
      expect(line).toMatchObject({ stockSpec: 'PVC tube' });
      expect(line).not.toHaveProperty('stockPartId');
    });
  });
  it('puts the errors of the server at the item they belong to', async () => {
    render('/work-orders/new', {
      [`${W}POST /orders`]: () => apiError(400, 'invalid_request', { fields: [{ field: 'items[1].quantity', code: 'out_of_range' }] }),
    });
    type(await screen.findByLabelText(new RegExp(t('orderTitle'))), 'Spares');
    fireEvent.click(screen.getByRole('button', { name: t('addItem') }));
    const item = (no: number) => within(screen.getByRole('group', { name: t('itemNo', { no }) }));
    await screen.findAllByLabelText(new RegExp(t('partName')));
    for (const no of [1, 2]) type(item(no).getByLabelText(new RegExp(t('partName'))), `Part ${no}`);
    fireEvent.click(screen.getByRole('button', { name: t('submitOrder') }));
    await waitFor(() => expect(item(2).getByLabelText(new RegExp(`^${t('quantity')}`)).getAttribute('aria-invalid')).toBe('true'));
    expect(item(1).getByLabelText(new RegExp(`^${t('quantity')}`)).getAttribute('aria-invalid')).toBeNull();
  });
  it('marks the items whose process was retired meanwhile', async () => {
    render('/work-orders/new', { [`${W}POST /orders`]: () => apiError(409, 'process_unavailable', { items: [{ index: 0 }] }) });
    type(await screen.findByLabelText(new RegExp(t('orderTitle'))), 'Spares');
    type(await screen.findByLabelText(new RegExp(t('partName'))), 'Plate');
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

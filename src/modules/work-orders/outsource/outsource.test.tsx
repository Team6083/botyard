import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Scope } from '../../../api/work-orders/client';
import type { CurrentSession } from '../../../auth/useSession';
import i18n from '../../../i18n';
import { apiError, renderApp, type Handlers } from '../../../test/renderApp';

const session = vi.hoisted(() => ({ user: null as CurrentSession['user'], signIn: vi.fn(), signOut: vi.fn() }));
vi.mock('../../../auth/useSession', async (original) => ({ ...(await original<typeof import('../../../auth/useSession')>()), useSession: () => session, useRejected: () => false }));
vi.mock('../../../config', async (original) => ({ ...(await original<typeof import('../../../config')>()), useRuntimeConfig: () => ({}) }));

beforeAll(() => i18n.changeLanguage('en'));
afterEach(() => vi.unstubAllGlobals());

const t = (key: string, o: Record<string, string | number> = {}) => i18n.t(`work-orders:${key}`, o);
const eva = { id: 'eva', name: 'Eva' };
const work = (no: number, more: Record<string, unknown> = {}) => ({
  id: `w${no}`, no, workshop: 'main', order: { id: 'o1', no: 5, title: 'Spares' }, status: 'accepted', statusReason: '', closedShort: false, overdue: false, priority: 'normal', fulfillment: 'outsourced', outsourceJob: null,
  source: { system: 'manual' }, part: { name: `Part ${no}`, partNumber: '', revision: '', material: '', fileLocation: '' }, quantity: 4, dueDate: null, note: '', process: { id: 'p1', name: 'Laser cutting' },
  stockSpec: '', stockSource: '', machine: '', assignee: null, requester: eva, createdAt: '2026-01-01T08:00:00Z', version: 1,
  counts: { produced: 0, passed: 0, rework: 0, scrapped: 0, awaitingInspection: 0, remaining: 4 }, ...more,
});
const progress = { total: 2, completed: 0, cancelled: 0, remaining: 8 };
let scopes: Scope[];
let job: Record<string, unknown>;
beforeEach(() => {
  session.user = { name: 'Eva' } as CurrentSession['user'];
  scopes = ['work_orders:view', 'work_orders:create', 'work_orders:manage'];
  job = {
    id: 'j1', no: 3, workshop: 'main', vendor: { name: 'Acme', contact: 'acme@example.org' }, stage: 'draft', expectedAt: null, assignee: eva, note: '', overdue: false, progress, version: 7,
    stageTimes: { designSentAt: null, quotedAt: null, confirmedAt: null, materialSentAt: null, startedAt: null, readyAt: null, receivedAt: null },
    createdBy: eva, createdAt: '2026-01-01T08:00:00Z', updatedAt: '2026-01-01T08:00:00Z', workOrders: [work(1), work(2)],
  };
});
const W = 'work-orders ';
const JOB = '/outsource-jobs/j1';
const handlers = (more: Handlers = {}): Handlers => ({
  'GET /me': () => [200, { sub: 'u', name: 'Eva', email: '', roles: [], isAdmin: false, allowed: true }],
  'GET /projects': () => [200, { items: [] }],
  [`${W}GET /me`]: () => [200, { sub: 'eva', name: 'Eva', email: '', roles: [], isAdmin: false, allowed: true }],
  [`${W}GET /workshops`]: () => [200, { items: [{ key: 'main', name: 'Workshop', isDefault: true, stockPartsEnabled: false, myRoles: [], myScopes: scopes }] }],
  [`${W}GET /workshops/main/processes`]: () => [200, { items: [] }],
  [`${W}GET /users`]: () => [200, { items: [] }],
  [`${W}GET /work-orders`]: () => [200, { items: [work(1), work(2)] }],
  [`${W}GET /outsource-jobs`]: () => [200, { items: [{ ...job, workOrders: undefined }] }],
  [`${W}GET ${JOB}`]: () => [200, job],
  [`${W}GET ${JOB}/events`]: () => [200, { items: [] }],
  ...more,
});
const render = (path: string, more: Handlers = {}) => renderApp(path, handlers(more), { workOrders: true });
const dialog = async () => within(await screen.findByRole('dialog'));
const type = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });
const labelled = (key: string) => new RegExp(`^${t(key)}`);
const button = (name: string) => screen.findByRole('button', { name });
/** Answers a change and keeps what was sent: the version and the body. */
const answer = (sent: (...args: unknown[]) => void, status = 200, body: () => unknown = () => job) => async (r: Request): Promise<[number, unknown]> => {
  sent(r.headers.get('If-Match'), await r.json());
  return [status, body()];
};

describe('the list of outsource jobs', () => {
  it('asks for unfinished jobs and applies the filters of the address', async () => {
    const asked = vi.fn();
    render('/work-orders/outsource?mine=true&overdue=true&sort=expected', { [`${W}GET /outsource-jobs`]: (r) => (asked(new URL(r.url).searchParams), [200, { items: [{ ...job, overdue: true, stage: 'on_hold' }] }]) });
    expect(await screen.findByRole('link', { name: 'OS-3 Acme' })).toBeTruthy();
    expect(screen.getAllByText('on_hold').length).toBeGreaterThan(0);
    expect(Object.fromEntries(asked.mock.calls[0]![0] as URLSearchParams)).toMatchObject({ stage: 'draft,design_sent,quoted,confirmed,material_sent,making,ready,received', assignee: 'me', overdue: 'true', sort: 'expected' });
    expect(screen.getByRole('link', { name: t('outsource.new') })).toBeTruthy();
  });
  it('offers a new job only to those who manage work orders', async () => {
    scopes = ['work_orders:view', 'work_orders:create', 'work_orders:produce'];
    render('/work-orders/outsource');
    expect(await screen.findByRole('link', { name: 'OS-3 Acme' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: t('outsource.new') })).toBeNull();
  });
});

describe('a new outsource job', () => {
  const pick = async (no: number) => {
    const box = () => within(screen.getByRole('row', { name: new RegExp(`WO-${no} `) })).getByRole<HTMLInputElement>('checkbox');
    fireEvent.click(box());
    await waitFor(() => expect(box().checked).toBe(true));
  };
  it('fills in the contact of an earlier vendor and keeps picks of other pages', async () => {
    const sent = vi.fn();
    render('/work-orders/outsource/new', {
      [`${W}GET /work-orders`]: (r) => {
        const query = new URL(r.url).searchParams;
        expect(Object.fromEntries(query)).toMatchObject({ status: 'accepted', outsourceJobId: 'none' });
        return query.get('cursor') ? [200, { items: [work(3)] }] : [200, { items: [work(1), work(2)], nextCursor: 'c' }];
      },
      [`${W}POST /outsource-jobs`]: answer(sent, 201),
    });
    await screen.findByRole('option', { name: 'Acme' });
    type(screen.getByLabelText(labelled('outsource.vendorName')), 'Acme');
    expect(screen.getByLabelText<HTMLInputElement>(t('outsource.vendorContact')).value).toBe('acme@example.org');
    await screen.findByText('WO-1 Part 1');
    await pick(1);
    fireEvent.click(screen.getByRole('button', { name: /next page/i }));
    await screen.findByText('WO-3 Part 3');
    await pick(3);
    expect(screen.getByText(new RegExp(t('outsource.picked', { count: 2, max: 100 })))).toBeTruthy();
    fireEvent.click(await button(t('outsource.create')));
    await waitFor(() => expect(sent).toHaveBeenCalledWith(null, { vendor: { name: 'Acme', contact: 'acme@example.org' }, workshop: 'main', expectedAt: null, assigneeId: 'eva', note: '', workOrderIds: ['w1', 'w3'] }));
    expect(await screen.findByRole('heading', { name: 'OS-3 Acme' })).toBeTruthy();
  });
  it('takes a new vendor, also when the earlier ones cannot be read, and goes on without refused work orders', async () => {
    const sent = vi.fn();
    let refuse = true;
    render('/work-orders/outsource/new', {
      [`${W}GET /outsource-jobs`]: () => apiError(400, 'invalid_request'),
      [`${W}POST /outsource-jobs`]: async (r) => {
        sent(await r.json());
        return refuse ? apiError(409, 'invalid_transition', { items: [{ id: 'w2', code: 'invalid_transition' }] }) : [201, job];
      },
    });
    expect(await screen.findByText(t('outsource.vendorsFailed'))).toBeTruthy();
    const vendor = screen.getByLabelText(labelled('outsource.vendorName'));
    fireEvent.change(vendor, { target: { value: within(vendor).getByRole<HTMLOptionElement>('option', { name: t('outsource.vendorNew') }).value } });
    fireEvent.click(await button(t('outsource.create')));
    const name = screen.getByLabelText(labelled('outsource.vendorNewName'));
    await waitFor(() => expect(name.getAttribute('aria-invalid')).toBe('true'));
    type(name, 'Bolt');
    await screen.findByText('WO-1 Part 1');
    await pick(1);
    await pick(2);
    fireEvent.click(await button(t('outsource.create')));
    const alert = within(await screen.findByRole('alert'));
    expect(alert.getByText('WO-2 Part 2')).toBeTruthy();
    refuse = false;
    fireEvent.click(alert.getByRole('button', { name: t('outsource.leaveOut') }));
    fireEvent.click(await button(t('outsource.create')));
    await waitFor(() => expect(sent).toHaveBeenLastCalledWith(expect.objectContaining({ vendor: { name: 'Bolt', contact: '' }, workOrderIds: ['w1'] })));
  });
});

describe('an outsource job', () => {
  it('offers someone without a role nothing to do, and links only web addresses in the note', async () => {
    scopes = ['work_orders:view', 'work_orders:create'];
    Object.assign(job, { stage: 'making', assignee: null, note: 'Quote: https://example.org/q, <b>javascript:alert(1)</b>' });
    render('/work-orders/outsource/j1');
    expect(await screen.findByRole('heading', { name: 'OS-3 Acme' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'https://example.org/q' }).getAttribute('href')).toBe('https://example.org/q');
    expect(screen.getByText(/<b>javascript:alert\(1\)<\/b>/)).toBeTruthy();
    for (const name of [i18n.t('actions.edit'), t('outsource.add'), t('more'), t('outsource.receive'), t('outsource.otherStage')]) expect(screen.queryByRole('button', { name })).toBeNull();
  });
  it('lets its assignee change the date and the note, and sends nothing else', async () => {
    scopes = ['work_orders:view', 'work_orders:create'];
    const sent = vi.fn();
    render('/work-orders/outsource/j1', { [`${W}PATCH ${JOB}`]: answer(sent) });
    fireEvent.click(await button(i18n.t('actions.edit')));
    const d = await dialog();
    expect(d.queryByLabelText(labelled('outsource.vendorName'))).toBeNull();
    type(d.getByLabelText(t('note')), 'Called');
    fireEvent.click(d.getByRole('button', { name: i18n.t('actions.save') }));
    await waitFor(() => expect(sent).toHaveBeenCalledWith('"7"', { note: 'Called' }));
  });
  it('says what is missing before it can be confirmed', async () => {
    Object.assign(job, { stage: 'quoted', workOrders: [work(1), work(2, { process: null })] });
    render('/work-orders/outsource/j1');
    expect(await screen.findByText(new RegExp(t('outsource.needsProcess')))).toBeTruthy();
    expect(screen.queryByRole('button', { name: t('outsource.next', { stage: t('stage.confirmed') }) })).toBeNull();
  });
  it('explains confirming, sends the version it read, and names the work orders in the way', async () => {
    Object.assign(job, { stage: 'quoted' });
    const sent = vi.fn();
    render('/work-orders/outsource/j1', {
      [`${W}POST ${JOB}/set-stage`]: async (r) => (sent(r.headers.get('If-Match'), await r.json()), apiError(409, 'process_required', { items: [{ id: 'w2', code: 'process_required' }] })),
    });
    fireEvent.click(await button(t('outsource.next', { stage: t('stage.confirmed') })));
    const d = await dialog();
    expect(d.getByText(t('outsource.effect.starts', { count: 2 }))).toBeTruthy();
    expect(d.getByText(t('outsource.effect.assigns', { count: 2, name: 'Eva' }))).toBeTruthy();
    type(d.getByLabelText(t('outsource.expectedAt')), '2026-02-01');
    fireEvent.click(d.getByRole('button', { name: t('outsource.confirm') }));
    await waitFor(() => expect(sent).toHaveBeenCalledWith('"7"', { stage: 'confirmed', expectedAt: '2026-02-01' }));
    expect(within(await d.findByRole('alert')).getByText('WO-2 Part 2')).toBeTruthy();
  });
  it('asks to load the latest after a conflict, and stops when the move is no longer possible', async () => {
    render('/work-orders/outsource/j1', {
      [`${W}POST ${JOB}/set-stage`]: () => {
        job = { ...job, stage: 'cancelled', version: 8 };
        return apiError(412, 'version_conflict');
      },
    });
    fireEvent.click(await button(t('outsource.next', { stage: t('stage.design_sent') })));
    const d = await dialog();
    fireEvent.click(d.getByRole('button', { name: t('outsource.setStage') }));
    fireEvent.click(await d.findByRole('button', { name: i18n.t('actions.loadLatest') }));
    expect(await d.findByText(t('outsource.movedOn', { stage: t('stage.cancelled') }))).toBeTruthy();
    expect(d.getByRole<HTMLButtonElement>('button', { name: t('outsource.setStage') }).disabled).toBe(true);
  });
  it('receives some of the work orders without a version, and puts errors at the right line', async () => {
    const inProgress = { status: 'in_progress' };
    Object.assign(job, { stage: 'ready', workOrders: [work(1, inProgress), work(2, inProgress), work(4, inProgress)] });
    const sent = vi.fn();
    render('/work-orders/outsource/j1', {
      [`${W}POST ${JOB}/receive`]: async (r) => (sent(r.headers.get('If-Match'), await r.json()), apiError(400, 'invalid_request', { fields: [{ field: 'items[1].quantity', code: 'out_of_range' }] })),
    });
    fireEvent.click(await button(t('outsource.receive')));
    const d = await dialog();
    const quantity = (no: number) => within(d.getByRole('group', { name: `WO-${no}` })).getByLabelText<HTMLInputElement>(t('outsource.receivedNow'));
    expect(quantity(1).value).toBe('4');
    type(quantity(1), '');
    type(quantity(4), '3');
    fireEvent.click(d.getByRole('button', { name: t('outsource.receive') }));
    await waitFor(() => expect(sent).toHaveBeenCalledWith(null, { items: [{ workOrderId: 'w2', quantity: 4, note: '' }, { workOrderId: 'w4', quantity: 3, note: '' }] }));
    await waitFor(() => expect(quantity(4).getAttribute('aria-invalid')).toBe('true'));
    expect(quantity(2).getAttribute('aria-invalid')).toBeNull();
    fireEvent.click(d.getByRole('button', { name: t('outsource.clearAll') }));
    fireEvent.click(d.getByRole('button', { name: t('outsource.receive') }));
    expect(await d.findByText(t('outsource.receiveNothing'))).toBeTruthy();
    expect(sent).toHaveBeenCalledTimes(1);
  });
  it('is cancelled only with a reason once confirmed', async () => {
    Object.assign(job, { stage: 'confirmed', workOrders: [work(1, { status: 'in_progress' })] });
    const sent = vi.fn();
    render('/work-orders/outsource/j1', { [`${W}POST ${JOB}/cancel`]: answer(sent) });
    fireEvent.click(await button(t('more')));
    fireEvent.click(await screen.findByRole('menuitem', { name: t('outsource.cancel') }));
    const d = await dialog();
    fireEvent.click(d.getByRole('button', { name: t('outsource.cancel') }));
    expect(await d.findByText(i18n.t('fieldCodes.required'))).toBeTruthy();
    type(d.getByLabelText(labelled('reason')), 'Too late');
    fireEvent.click(d.getByRole('button', { name: t('outsource.cancel') }));
    await waitFor(() => expect(sent).toHaveBeenCalledWith('"7"', { reason: 'Too late' }));
  });
  it('names work orders in its history, also those that left', async () => {
    const event = (id: string, action: string, changes: unknown[]) => ({ id, action, actor: eva, at: '2026-01-01T08:00:00Z', automatic: false, changes, reason: null });
    render('/work-orders/outsource/j1', {
      [`${W}GET /work-orders/w9`]: () => [200, work(9)],
      [`${W}GET ${JOB}/events`]: () => [200, { items: [
        event('e2', 'update_work_orders', [{ field: 'workOrderIds', from: 'w9', to: null }]),
        event('e1', 'create', [{ field: 'vendor.name', from: null, to: 'Acme' }, { field: 'stage', from: 'draft', to: 'warp' }, ...['w1', 'w2', 'w9'].map((to) => ({ field: 'workOrderIds', from: null, to }))]),
      ] }],
    });
    expect(await screen.findByText('Added: WO-1 Part 1, WO-2 Part 2, WO-9 Part 9')).toBeTruthy();
    expect(screen.getByText('Taken out: WO-9 Part 9')).toBeTruthy();
    expect(screen.getByText('Vendor: Acme')).toBeTruthy();
    expect(screen.getByText('Stage: Draft → warp')).toBeTruthy();
  });
});

describe('a work order in an outsource job', () => {
  const show = (more: Record<string, unknown>) =>
    render('/work-orders/w1', {
      [`${W}GET /work-orders/w1`]: () => [200, work(1, more)],
      [`${W}GET /work-orders/w1/records`]: () => [200, { items: [] }],
      [`${W}GET /work-orders/w1/events`]: () => [200, { items: [] }],
    });
  const outsourceJob = { id: 'j1', no: 3, stage: 'quoted', vendorName: 'Acme', expectedAt: null };
  it('leads to the job and says when work starts', async () => {
    show({ outsourceJob });
    expect((await screen.findByRole('link', { name: 'OS-3 Acme' })).getAttribute('href')).toBe('/work-orders/outsource/j1');
    expect(screen.getByText(t('outsource.startsWithJob', { job: 'OS-3' }))).toBeTruthy();
    fireEvent.click(await button(i18n.t('actions.edit')));
    expect((await dialog()).queryByLabelText(t('fulfillment.label'))).toBeNull();
  });
  it('says to add it to one when it is in none', async () => {
    show({});
    expect(await screen.findByText(t('errors.outsource_job_required'))).toBeTruthy();
  });
});

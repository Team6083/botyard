import { describe, expect, it } from 'vitest';
import type { Scope, WorkOrder, WorkOrderRecord } from '../../api/work-orders/client';
import { actionsFor, canVoid, editableFields, lacksRole, listSteps, primaryAction, type Action, type Viewer } from './rules';
import { itemBody, emptyItem, patchBody, valuesOf } from './workOrderForm';
import { filterQuery, readFilters } from './filters';

const workOrder = (more: Partial<WorkOrder> = {}, awaitingInspection = 0) =>
  ({
    status: 'submitted', requester: { id: 'eva', name: 'Eva' }, fulfillment: 'in_house', closedShort: false, source: { system: 'manual' },
    part: { name: 'Plate', partNumber: '', revision: '', material: '', fileLocation: '' }, quantity: 4, dueDate: null, note: '', process: null, stockSpec: '', stockSource: '', machine: '', assignee: null, priority: 'normal',
    counts: { produced: 0, passed: 0, rework: 0, scrapped: 0, awaitingInspection, remaining: 4 }, ...more,
  }) as WorkOrder;
const viewer = (sub: string, ...scopes: Scope[]): Viewer => ({ sub, scopes: ['work_orders:view', 'work_orders:create', ...scopes] });
const requester = viewer('eva');
const other = viewer('x');
const manager = viewer('m', 'work_orders:manage');
const maker = viewer('p', 'work_orders:produce');
const inspector = viewer('i', 'work_orders:inspect');

describe('actionsFor', () => {
  it.each<[string, Partial<WorkOrder>, number, Viewer, string[]]>([
    ['the requester, submitted', {}, 0, requester, ['cancel']],
    ['the requester, returned', { status: 'returned' }, 0, requester, ['resubmit', 'cancel']],
    ['the requester, accepted', { status: 'accepted' }, 0, requester, []],
    ['someone else', {}, 0, other, []],
    ['a manager, submitted', {}, 0, manager, ['accept', 'return', 'cancel']],
    ['a manager, accepted', { status: 'accepted' }, 0, manager, ['return', 'cancel']],
    ['a manager, in progress', { status: 'in_progress' }, 0, manager, ['closeShort', 'cancel']],
    ['a manager, awaiting inspection', { status: 'in_progress' }, 2, manager, ['cancel']],
    ['a manager, completed', { status: 'completed' }, 0, manager, []],
    ['a manager, closed short', { status: 'completed', closedShort: true }, 0, manager, ['reopen']],
    ['a maker, accepted', { status: 'accepted' }, 0, maker, ['start', 'produce']],
    ['a maker, accepted but outsourced', { status: 'accepted', fulfillment: 'outsourced' }, 0, maker, []],
    ['a manager, outsourced in progress', { status: 'in_progress', fulfillment: 'outsourced' }, 0, manager, ['produce', 'closeShort', 'cancel']],
    ['a manager, outsourced but accepted', { status: 'accepted', fulfillment: 'outsourced' }, 0, manager, ['return', 'cancel']],
    ['a maker, in progress', { status: 'in_progress' }, 0, maker, ['produce']],
    ['an inspector with nothing to inspect', { status: 'in_progress' }, 0, inspector, []],
    ['an inspector', { status: 'in_progress' }, 1, inspector, ['inspect']],
    ['a status of a later version', { status: 'paused' as WorkOrder['status'] }, 0, viewer('eva', 'work_orders:manage', 'work_orders:produce'), []],
  ])('%s', (_, more, awaiting, v, want) => {
    expect(actionsFor(workOrder(more, awaiting), v)).toEqual(want);
  });
});

describe('lacksRole', () => {
  const mine = { status: 'accepted', assignee: { id: 'eva', name: 'Eva' } } as const;
  it.each<[string, Partial<WorkOrder>, Viewer, boolean]>([
    ['the assignee without the role', mine, requester, true],
    ['an assignee who may only manage', mine, viewer('eva', 'work_orders:manage'), true],
    ['an assignee with the role', mine, viewer('eva', 'work_orders:produce'), false],
    ['someone else', mine, other, false],
    ['outsourced work', { ...mine, fulfillment: 'outsourced' }, requester, false],
    ['finished work', { ...mine, status: 'completed' }, requester, false],
  ])('%s', (_, more, v, want) => {
    expect(lacksRole(workOrder(more), v)).toBe(want);
  });
});

describe('editableFields', () => {
  it.each<[string, Partial<WorkOrder>, Viewer, string[]]>([
    ['the requester before acceptance', {}, requester, ['request', 'part', 'making']],
    ['an order from the BOM', { source: { system: 'part-numbers' } as WorkOrder['source'] }, requester, ['request', 'making']],
    ['the requester after acceptance', { status: 'accepted' }, requester, []],
    ['a manager, accepted', { status: 'accepted' }, manager, ['making', 'machine', 'fulfillment', 'planning']],
    ['a manager, accepted and in an outsource job', { status: 'accepted', outsourceJob: { id: 'j' } as WorkOrder['outsourceJob'] }, manager, ['making', 'machine', 'planning']],
    ['a manager, in progress', { status: 'in_progress' }, manager, ['making', 'machine', 'planning']],
    ['a manager, returned', { status: 'returned' }, manager, ['request', 'part', 'making']],
    ['a manager, completed', { status: 'completed' }, manager, []],
  ])('%s', (_, more, v, want) => {
    expect(editableFields(workOrder(more), v)).toEqual(want);
  });
});

describe('canVoid', () => {
  const record = (more: Partial<WorkOrderRecord> = {}) => ({ kind: 'production', createdBy: { id: 'p', name: 'Pat' }, voidedAt: null, ...more }) as WorkOrderRecord;
  const working = workOrder({ status: 'in_progress' });
  it('allows managers, and people their own reports while they may still make them', () => {
    expect(canVoid(record(), working, manager)).toBe(true);
    expect(canVoid(record(), working, maker)).toBe(true);
    expect(canVoid(record(), working, viewer('p'))).toBe(false);
    expect(canVoid(record({ kind: 'inspection' }), working, maker)).toBe(false);
    expect(canVoid(record({ createdBy: { id: 'z', name: 'Z' } as WorkOrderRecord['createdBy'] }), working, maker)).toBe(false);
  });
  it('refuses voided reports and work that was closed short', () => {
    expect(canVoid(record({ voidedAt: '2026-01-01T00:00:00Z' }), working, manager)).toBe(false);
    expect(canVoid(record(), workOrder({ status: 'completed' }), manager)).toBe(true);
    expect(canVoid(record(), workOrder({ status: 'completed', closedShort: true }), manager)).toBe(false);
  });
});

describe('patchBody', () => {
  it('sends only what changed, of the groups that were shown', () => {
    const w = workOrder({ process: { id: 'p1', name: 'Laser' } as WorkOrder['process'] });
    const values = { ...valuesOf(w), quantity: '5', processId: '', priority: 'high' as const };
    expect(patchBody(w, values, ['request', 'making'])).toEqual({ quantity: 5, processId: null });
    expect(patchBody(w, valuesOf(w), ['part', 'request', 'making', 'machine', 'fulfillment', 'planning'])).toEqual({});
    expect(patchBody(w, { ...values, part: { ...w.part, name: 'Panel' } }, ['part'])).toEqual({ part: { ...w.part, name: 'Panel' } });
  });
  it('turns empty choices of a new item into null', () => {
    expect(itemBody(emptyItem())).toMatchObject({ quantity: 1, dueDate: null, processId: null });
  });
});

describe('filters', () => {
  it('shows unfinished work by default and ignores unknown values', () => {
    expect(filterQuery(readFilters(new URLSearchParams('status=nope&priority=urgent')))).toEqual({ status: ['submitted', 'returned', 'accepted', 'in_progress'] });
    expect(filterQuery(readFilters(new URLSearchParams('status=all&people=unassigned&overdue=true&sort=due&process=none&fulfillment=outsourced')))).toEqual({ assignee: 'none', overdue: 'true', sort: 'due', processId: 'none', fulfillment: 'outsourced' });
  });
});

describe('the usual next step', () => {
  const next = (remaining: number, ...actions: Action[]) => primaryAction({ counts: { remaining } } as WorkOrder, actions);
  it('is to inspect before making more, and to start before reporting', () => {
    expect(next(2, 'produce', 'inspect', 'cancel')).toBe('inspect');
    expect(next(2, 'start', 'produce')).toBe('start');
    expect(next(2, 'produce')).toBe('produce');
  });
  it('is nothing when only spares could be made, or only exceptions are left', () => {
    expect(next(0, 'produce')).toBeUndefined();
    expect(next(2, 'cancel', 'return')).toBeUndefined();
  });
});

describe('listSteps', () => {
  const both = viewer('b', 'work_orders:produce', 'work_orders:inspect');
  const mine = (awaiting: number, remaining: number, more: Partial<WorkOrder> = {}) => {
    const w = workOrder({ status: 'in_progress', assignee: { id: 'b', name: 'Bo' } as WorkOrder['assignee'], ...more }, awaiting);
    return { ...w, counts: { ...w.counts, remaining } };
  };
  it.each<[string, WorkOrder, Viewer, string[]]>([
    ['own work, partly made', mine(1, 3), both, ['produce', 'inspect']],
    ['own work, all made', mine(4, 0), both, ['inspect']],
    ['own work, nothing to inspect', mine(0, 4), both, ['produce']],
    ['own work, not started', mine(0, 4, { status: 'accepted' }), both, ['start']],
    ['own work without the maker role', mine(1, 3), viewer('b', 'work_orders:inspect'), ['inspect']],
    ['work of someone else', mine(1, 3, { assignee: null }), both, ['inspect']],
  ])('%s', (_, w, v, want) => {
    expect(listSteps(w, v)).toEqual(want);
  });
});

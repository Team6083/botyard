import { ApiError } from '@team6083/ui';
import { describe, expect, it } from 'vitest';
import type { OutsourceJob, OutsourceStage, Scope, WorkOrder } from '../../../api/work-orders/client';
import { jobFilterQuery, readJobFilters } from '../filters';
import type { Viewer } from '../rules';
import { jobPatch, jobValuesOf, receiveItems, receiveSchema, receiveValuesOf, vendorsOf } from './form';
import { refusedWorkOrders } from './refused';
import { canCancelJob, cancelJobNeedsReason, canChangeWorkOrders, editableJobFields, moveKind, nextStage, receivable, stagesFor } from './rules';

const work = (id: string, status = 'accepted', { produced = 0, remaining = 2, process = { id: 'p1', name: 'Laser' } as WorkOrder['process'] } = {}) =>
  ({ id, status, process, counts: { produced, remaining } }) as WorkOrder;
const job = (stage: string, workOrders = [work('a')], more: Partial<OutsourceJob> = {}) =>
  ({ stage: stage as OutsourceStage, workOrders, assignee: { id: 'ann', name: 'Ann' }, vendor: { name: 'Acme', contact: 'a@example.org' }, expectedAt: null, note: '', ...more }) as OutsourceJob;
const viewer = (sub: string, ...scopes: Scope[]): Viewer => ({ sub, scopes: ['work_orders:view', 'work_orders:create', ...scopes] });
const manager = viewer('m', 'work_orders:manage');
const maker = viewer('p', 'work_orders:produce');
const ann = viewer('ann');
const started = [work('a', 'in_progress')];
const made = [work('a', 'in_progress', { produced: 1, remaining: 1 }), work('b', 'in_progress')];
const LATER = ['received', 'closed', 'cancelled', 'on_hold'];

describe('stagesFor', () => {
  it.each<[string, OutsourceJob, Viewer, string[], string | undefined]>([
    ['a manager, draft', job('draft'), manager, ['design_sent', 'quoted', 'confirmed'], 'design_sent'],
    ['a manager, quoted', job('quoted'), manager, ['draft', 'design_sent', 'confirmed'], 'confirmed'],
    ['a manager, quoted without work orders', job('quoted', []), manager, ['draft', 'design_sent'], undefined],
    ['a manager, quoted without a process', job('quoted', [work('a', 'accepted', { process: null })]), manager, ['draft', 'design_sent'], undefined],
    ['a maker, quoted', job('quoted'), maker, [], undefined],
    ['the assignee', job('confirmed', started), ann, [], undefined],
    ['a manager, making', job('making', started), manager, ['draft', 'design_sent', 'quoted', 'confirmed', 'material_sent', 'ready'], 'ready'],
    ['a manager, something made', job('making', made), manager, ['confirmed', 'material_sent', 'ready'], 'ready'],
    ['a manager, something completed', job('making', [work('a', 'completed'), work('b', 'in_progress')]), manager, ['confirmed', 'material_sent', 'ready'], 'ready'],
    ['a maker, confirmed', job('confirmed', started), maker, ['material_sent', 'making', 'ready'], 'material_sent'],
    ['a maker, ready', job('ready', started), maker, ['material_sent', 'making'], undefined],
    ...LATER.map((s): [string, OutsourceJob, Viewer, string[], undefined] => [s, job(s, started), manager, [], undefined]),
  ])('%s', (_, j, v, want, next) => {
    expect(stagesFor(j, v)).toEqual(want);
    expect(nextStage(j, v)).toBe(next);
  });
  it('tells what a move does', () => {
    expect([moveKind('draft', 'quoted'), moveKind('draft', 'confirmed'), moveKind('ready', 'making'), moveKind('ready', 'draft')]).toEqual(['forward', 'confirm', 'back', 'revert']);
  });
});

describe('what else to offer', () => {
  it('locks the vendor once confirmed, and everything in the end', () => {
    expect(editableJobFields(job('quoted'), manager)).toContain('vendorName');
    for (const s of ['confirmed', 'received']) expect(editableJobFields(job(s), manager)).toEqual(['vendorContact', 'assignee', 'expectedAt', 'note']);
    expect(editableJobFields(job('making'), ann)).toEqual(['expectedAt', 'note']);
    expect(editableJobFields(job('making'), maker)).toEqual([]);
    for (const s of ['closed', 'cancelled', 'on_hold']) for (const v of [manager, ann]) expect(editableJobFields(job(s), v)).toEqual([]);
  });
  it('changes the work orders before confirmation only', () => {
    expect(['draft', 'design_sent', 'quoted', 'confirmed', ...LATER].filter((s) => canChangeWorkOrders(job(s), manager))).toEqual(['draft', 'design_sent', 'quoted']);
    expect(canChangeWorkOrders(job('draft'), ann)).toBe(false);
  });
  it('receives what is in progress, from confirmation until the end', () => {
    const all = [work('a', 'in_progress'), work('b', 'completed'), work('c', 'cancelled')];
    for (const s of ['confirmed', 'material_sent', 'making', 'ready', 'received']) for (const v of [manager, maker]) expect(receivable(job(s, all), v).map((w) => w.id)).toEqual(['a']);
    for (const s of ['draft', 'closed', 'cancelled', 'on_hold']) expect(receivable(job(s, all), manager)).toEqual([]);
    expect(receivable(job('making', all), ann)).toEqual([]);
  });
  it('cancels while nothing was made, with a reason once confirmed', () => {
    expect([canCancelJob(job('draft'), manager), canCancelJob(job('making', started), manager), canCancelJob(job('making', made), manager), canCancelJob(job('draft'), maker)]).toEqual([true, true, false, false]);
    for (const s of ['closed', 'cancelled', 'on_hold']) expect(canCancelJob(job(s, []), manager)).toBe(false);
    expect([cancelJobNeedsReason(job('quoted')), cancelJobNeedsReason(job('confirmed'))]).toEqual([false, true]);
  });
});

describe('jobPatch', () => {
  const all = ['vendorName', 'vendorContact', 'assignee', 'expectedAt', 'note'] as const;
  it('sends only what changed, of the fields that were shown, and the vendor as a whole', () => {
    const j = job('draft', [], { expectedAt: '2026-01-05' });
    const values = jobValuesOf(j);
    expect(jobPatch(j, values, all)).toEqual({});
    const changed = { vendor: { name: 'Bolt', contact: 'b' }, expectedAt: '', assigneeId: '', note: 'x' };
    expect(jobPatch(j, changed, all)).toEqual({ vendor: { name: 'Bolt', contact: 'b' }, expectedAt: null, assigneeId: null, note: 'x' });
    expect(jobPatch(j, changed, ['expectedAt', 'note'])).toEqual({ expectedAt: null, note: 'x' });
    expect(jobPatch(j, changed, ['vendorContact'])).toEqual({ vendor: { name: 'Acme', contact: 'b' } });
  });
});

it('vendorsOf keeps the newest contact of each vendor', () => {
  const at = (name: string, contact: string) => ({ vendor: { name, contact } });
  expect(vendorsOf([at('Acme', 'new'), at('Bolt', ''), at('Acme', 'old')])).toEqual([{ name: 'Acme', contact: 'new' }, { name: 'Bolt', contact: '' }]);
});

describe('receiving', () => {
  it('starts from what remains and leaves out lines without a quantity', () => {
    const values = receiveValuesOf([work('a'), work('b', 'in_progress', { remaining: 0 }), work('c')]);
    expect(values.lines.map((l) => l.quantity)).toEqual(['2', '', '2']);
    values.lines[2]!.quantity = '0';
    expect(receiveItems(values)).toEqual([{ workOrderId: 'a', quantity: 2, note: '' }]);
  });
  it('does not lose the note of a line without a quantity', () => {
    const result = receiveSchema.safeParse({ lines: [{ workOrderId: 'a', quantity: '', note: 'One is bent' }] });
    expect(result.error?.issues.map((i) => i.path)).toEqual([['lines', 0, 'quantity']]);
  });
});

it('refusedWorkOrders finds them in details and by their place in the list', () => {
  expect(refusedWorkOrders(new ApiError(409, 'process_required', '', { items: [{ id: 'a', code: 'process_required' }, null, { index: 1 }] }))).toEqual({ ids: ['a'], rest: [] });
  const fields = ['add[1]', 'items[0].workOrderId', 'items[0].quantity', 'add[9]'].map((field) => ({ field, code: 'invalid' }));
  expect(refusedWorkOrders(new ApiError(400, 'invalid_request', '', { fields }), ['a', 'b'])).toEqual({ ids: ['b', 'a'], rest: [fields[2], fields[3]] });
});

it('the list shows unfinished jobs by default', () => {
  expect(jobFilterQuery(readJobFilters(new URLSearchParams('stage=nope')))).toEqual({ stage: ['draft', 'design_sent', 'quoted', 'confirmed', 'material_sent', 'making', 'ready', 'received'] });
  expect(jobFilterQuery(readJobFilters(new URLSearchParams('stage=all&mine=true&overdue=true&sort=expected')))).toEqual({ assignee: 'me', overdue: 'true', sort: 'expected' });
});

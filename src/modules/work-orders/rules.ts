import type { Scope, WorkOrder, WorkOrderRecord } from '../../api/work-orders/client';

/** Who is looking at a work order. */
export interface Viewer {
  sub: string;
  /** What the server lets them do in the work order's workshop. */
  scopes: readonly Scope[];
}

export type Action = 'accept' | 'resubmit' | 'start' | 'produce' | 'inspect' | 'return' | 'closeShort' | 'reopen' | 'cancel';

/** The fields of a work order that are changed together. */
export type FieldGroup = 'request' | 'part' | 'making' | 'machine' | 'fulfillment' | 'planning';

const isRequester = (w: WorkOrder, v: Viewer) => w.requester.id === v.sub;

/**
 * What to offer on a work order. The server decides again; this mirrors its rules so that nothing is offered that it
 * would refuse. A status the app does not know allows nothing.
 */
export function actionsFor(w: WorkOrder, v: Viewer): Action[] {
  const manage = v.scopes.includes('work_orders:manage');
  const own = manage || isRequester(w, v);
  const inHouse = w.fulfillment === 'in_house';
  const { status } = w;
  const offered: Record<Action, boolean> = {
    accept: manage && status === 'submitted',
    resubmit: own && status === 'returned',
    start: v.scopes.includes('work_orders:produce') && status === 'accepted' && inHouse,
    // Whoever manages outsourced work may also report what arrived from the vendor.
    produce: (v.scopes.includes('work_orders:produce') && (status === 'in_progress' || (status === 'accepted' && inHouse))) || (manage && w.fulfillment === 'outsourced' && status === 'in_progress'),
    inspect: v.scopes.includes('work_orders:inspect') && status === 'in_progress' && w.counts.awaitingInspection > 0,
    return: manage && (status === 'submitted' || status === 'accepted'),
    closeShort: manage && status === 'in_progress' && w.counts.awaitingInspection === 0,
    reopen: manage && status === 'completed' && w.closedShort,
    cancel: status === 'submitted' || status === 'returned' ? own : manage && (status === 'accepted' || status === 'in_progress'),
  };
  return (Object.keys(offered) as Action[]).filter((a) => offered[a]);
}

/** The steps that move the work on, in their order; the other actions are exceptions. */
export const STEPS = ['accept', 'resubmit', 'start', 'produce', 'inspect'] as const satisfies Action[];
export type Step = (typeof STEPS)[number];

/** The usual next one of the offered steps. None when all parts were made and someone else has to inspect them. */
export function primaryAction(w: WorkOrder, actions: readonly Action[]): Step | undefined {
  const usual: Step[] = ['accept', 'resubmit', 'start', 'inspect'];
  if (w.counts.remaining > 0) usual.push('produce');
  return usual.find((s) => actions.includes(s));
}

/** The steps to offer in a list: the usual next one, and on the viewer's own work also making the rest while finished parts await inspection. */
export function listSteps(w: WorkOrder, v: Viewer): Step[] {
  const actions = actionsFor(w, v);
  const primary = primaryAction(w, actions);
  const makesRest = primary === 'inspect' && w.assignee?.id === v.sub && w.counts.remaining > 0;
  return STEPS.filter((s) => s === primary || (makesRest && s === 'produce' && actions.includes(s)));
}

/** Work under way can only be cancelled with a reason. */
export const cancelNeedsReason = (w: WorkOrder) => w.status === 'accepted' || w.status === 'in_progress';

export function editableFields(w: WorkOrder, v: Viewer): FieldGroup[] {
  const manage = v.scopes.includes('work_orders:manage');
  const own = manage || isRequester(w, v);
  const { status } = w;
  const open = status === 'submitted' || status === 'returned';
  const working = status === 'accepted' || status === 'in_progress';
  const planned = manage && (status === 'submitted' || working);
  const allowed: Record<FieldGroup, boolean> = {
    request: own && open,
    // What another system sent stays as it was sent.
    part: own && open && w.source.system === 'manual',
    making: (own && open) || (manage && working),
    machine: planned,
    // Work in an outsource job has to be taken out of it first.
    fulfillment: manage && !w.outsourceJob && (status === 'submitted' || status === 'accepted'),
    planning: planned,
  };
  return (Object.keys(allowed) as FieldGroup[]).filter((g) => allowed[g]);
}

/** Whether to offer arranging accepted work: who makes it, on what, and how urgently. */
export const canPlan = (w: WorkOrder, v: Viewer) => w.status === 'accepted' && v.scopes.includes('work_orders:manage');

/** Whether the viewer was given work that they may not do: being assigned does not bring the role it takes. */
export const lacksRole = (w: WorkOrder, v: Viewer) =>
  w.assignee?.id === v.sub && w.fulfillment === 'in_house' && (w.status === 'accepted' || w.status === 'in_progress') && !v.scopes.includes('work_orders:produce');

/** The work orders with parts the viewer may inspect, whoever makes them. */
export const toInspect = (workOrders: readonly WorkOrder[], viewer: (w: WorkOrder) => Viewer) => workOrders.filter((w) => actionsFor(w, viewer(w)).includes('inspect'));

/** What can be settled while accepting. */
export const acceptFields: FieldGroup[] = ['making', 'machine', 'fulfillment', 'planning'];

export function canVoid(record: WorkOrderRecord, w: WorkOrder, v: Viewer): boolean {
  if (record.voidedAt || !(w.status === 'in_progress' || (w.status === 'completed' && !w.closedShort))) return false;
  if (v.scopes.includes('work_orders:manage')) return true;
  const needed = record.kind === 'production' ? 'work_orders:produce' : 'work_orders:inspect';
  return record.createdBy.id === v.sub && v.scopes.includes(needed);
}

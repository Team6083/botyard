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
    produce: v.scopes.includes('work_orders:produce') && (status === 'in_progress' || (status === 'accepted' && inHouse)),
    inspect: v.scopes.includes('work_orders:inspect') && status === 'in_progress' && w.counts.awaitingInspection > 0,
    return: manage && (status === 'submitted' || status === 'accepted'),
    closeShort: manage && status === 'in_progress' && w.counts.awaitingInspection === 0,
    reopen: manage && status === 'completed' && w.closedShort,
    cancel: status === 'submitted' || status === 'returned' ? own : manage && (status === 'accepted' || status === 'in_progress'),
  };
  return (Object.keys(offered) as Action[]).filter((a) => offered[a]);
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
    fulfillment: manage && (status === 'submitted' || status === 'accepted'),
    planning: planned,
  };
  return (Object.keys(allowed) as FieldGroup[]).filter((g) => allowed[g]);
}

/** What can be settled while accepting. */
export const acceptFields: FieldGroup[] = ['making', 'machine', 'fulfillment', 'planning'];

export function canVoid(record: WorkOrderRecord, w: WorkOrder, v: Viewer): boolean {
  if (record.voidedAt || !(w.status === 'in_progress' || (w.status === 'completed' && !w.closedShort))) return false;
  if (v.scopes.includes('work_orders:manage')) return true;
  const needed = record.kind === 'production' ? 'work_orders:produce' : 'work_orders:inspect';
  return record.createdBy.id === v.sub && v.scopes.includes(needed);
}

import type { Fulfillment, OutsourceJobFilters, OutsourceStage, Priority, WorkOrderFilters, WorkOrderStatus } from '../../api/work-orders/client';

export const STATUSES = ['submitted', 'returned', 'accepted', 'in_progress', 'completed', 'cancelled'] as const satisfies WorkOrderStatus[];
export const PRIORITIES = ['high', 'normal', 'low'] as const satisfies Priority[];
export const OPEN: WorkOrderStatus[] = ['submitted', 'returned', 'accepted', 'in_progress'];
export const FULFILLMENTS = ['in_house', 'outsourced'] as const satisfies Fulfillment[];
export const PEOPLE = ['requested', 'assigned', 'unassigned'] as const;

/** The work of one kind of person, and "all" with every filter. */
export const VIEWS = ['mine', 'review', 'plan', 'inspect', 'returned', 'all'] as const;
export type View = (typeof VIEWS)[number];

/** The views the server can filter; what to inspect is picked out of the work in progress. */
export const VIEW_FILTERS: Record<Exclude<View, 'inspect' | 'all'>, WorkOrderFilters> = {
  mine: { assignee: 'me', status: ['accepted', 'in_progress'], sort: 'urgent' },
  review: { status: ['submitted'], sort: 'urgent' },
  plan: { status: ['accepted'], assignee: 'none', sort: 'urgent' },
  returned: { requester: 'me', status: ['returned'], sort: 'urgent' },
};

/** The view in the address. Filters without one belong to the list of all; undefined when the address says nothing. */
export function readView(params: URLSearchParams): View | undefined {
  return oneOf(VIEWS, params.get('view')) ?? (params.size > 0 ? 'all' : undefined);
}

export const PLAN_GROUPS = ['process', 'stock', 'machine', 'assignee'] as const;

export const oneOf = <T extends string>(values: readonly T[], value: string | null): T | undefined => values.find((v) => v === value);

/** The filters in the address of the list, so that going back or sharing the address keeps them. Unknown values are ignored. */
export function readFilters(params: URLSearchParams) {
  return {
    /** Unfinished work unless something else is chosen. */
    status: oneOf(['open', 'all', ...STATUSES] as const, params.get('status')) ?? 'open',
    people: oneOf(PEOPLE, params.get('people')),
    priority: oneOf(PRIORITIES, params.get('priority')),
    process: params.get('process') || undefined,
    fulfillment: oneOf(FULFILLMENTS, params.get('fulfillment')),
    overdue: params.get('overdue') === 'true',
    sort: params.get('sort') === 'due' ? ('due' as const) : undefined,
  };
}
export type Filters = ReturnType<typeof readFilters>;

/** The filters as the API takes them. */
export function filterQuery(f: Filters): WorkOrderFilters {
  return {
    status: f.status === 'all' ? undefined : f.status === 'open' ? OPEN : [f.status],
    requester: f.people === 'requested' ? 'me' : undefined,
    assignee: f.people === 'assigned' ? 'me' : f.people === 'unassigned' ? 'none' : undefined,
    priority: f.priority,
    processId: f.process,
    fulfillment: f.fulfillment,
    overdue: f.overdue ? 'true' : undefined,
    sort: f.sort,
  };
}

/** In the order a job goes through them; `cancelled` is outside of that order. */
export const STAGES = ['draft', 'design_sent', 'quoted', 'confirmed', 'material_sent', 'making', 'ready', 'received', 'closed', 'cancelled'] as const satisfies OutsourceStage[];
export const OPEN_STAGES = STAGES.filter((s) => s !== 'closed' && s !== 'cancelled');

/** The filters of the outsource jobs, in the address too. */
export function readJobFilters(params: URLSearchParams) {
  return {
    /** Unfinished jobs unless something else is chosen. */
    stage: oneOf(['open', 'all', ...STAGES] as const, params.get('stage')) ?? 'open',
    mine: params.get('mine') === 'true',
    overdue: params.get('overdue') === 'true',
    sort: params.get('sort') === 'expected' ? ('expected' as const) : undefined,
  };
}
export type JobFilters = ReturnType<typeof readJobFilters>;

export function jobFilterQuery(f: JobFilters): OutsourceJobFilters {
  return {
    stage: f.stage === 'all' ? undefined : f.stage === 'open' ? OPEN_STAGES : [f.stage],
    assignee: f.mine ? 'me' : undefined,
    overdue: f.overdue ? 'true' : undefined,
    sort: f.sort,
  };
}

import type { Priority, WorkOrderFilters, WorkOrderStatus } from '../../api/work-orders/client';

export const STATUSES = ['submitted', 'returned', 'accepted', 'in_progress', 'completed', 'cancelled'] as const satisfies WorkOrderStatus[];
export const PRIORITIES = ['high', 'normal', 'low'] as const satisfies Priority[];
export const OPEN: WorkOrderStatus[] = ['submitted', 'returned', 'accepted', 'in_progress'];
export const PEOPLE = ['requested', 'assigned', 'unassigned'] as const;

const oneOf = <T extends string>(values: readonly T[], value: string | null): T | undefined => values.find((v) => v === value);

/** The filters in the address of the list, so that going back or sharing the address keeps them. Unknown values are ignored. */
export function readFilters(params: URLSearchParams) {
  return {
    /** Unfinished work unless something else is chosen. */
    status: oneOf(['open', 'all', ...STATUSES] as const, params.get('status')) ?? 'open',
    people: oneOf(PEOPLE, params.get('people')),
    priority: oneOf(PRIORITIES, params.get('priority')),
    process: params.get('process') || undefined,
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
    overdue: f.overdue ? 'true' : undefined,
    sort: f.sort,
  };
}

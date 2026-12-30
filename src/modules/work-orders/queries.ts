import { infiniteQueryOptions, queryOptions, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { allPages, body, ifMatch, useWorkOrders, type BatchSet, type OrderCreate, type OrderFilters, type OrderSummary, type RecordCreate, type WorkOrder, type WorkOrderAccept, type WorkOrderFilters, type WorkOrderPatch, type WorkOrderRecord, type WorkOrdersClient } from '../../api/work-orders/client';
import { VIEW_FILTERS } from './filters';

/** Orders, work orders, outsource jobs and what belongs to them. A change of one shows up in lists, orders, jobs and histories. */
export const DATA = ['work-orders', 'data'];
export const PAGE = 50;

export const meQuery = (api: WorkOrdersClient) =>
  queryOptions({ queryKey: ['work-orders', 'me'], queryFn: ({ signal }) => body(api.GET('/me', { signal })) });

export const workshopsQuery = (api: WorkOrdersClient) =>
  queryOptions({ queryKey: ['work-orders', 'workshops'], queryFn: async ({ signal }) => (await body(api.GET('/workshops', { signal }))).items });

/** Every process of a workshop, retired ones too, for names. */
export const processesQuery = (api: WorkOrdersClient, key: string) =>
  queryOptions({
    queryKey: ['work-orders', 'processes', key],
    queryFn: async ({ signal }) => (await body(api.GET('/workshops/{key}/processes', { params: { path: { key } }, signal }))).items,
  });

export const workOrdersQuery = (api: WorkOrdersClient, filters: WorkOrderFilters, cursor?: string) =>
  queryOptions({
    queryKey: [...DATA, 'list', filters, cursor],
    queryFn: ({ signal }) => body(api.GET('/work-orders', { params: { query: { ...filters, cursor, limit: PAGE } }, signal })),
  });

/** The first page of a view; it also tells how many there are. */
export const viewQuery = (api: WorkOrdersClient, view: keyof typeof VIEW_FILTERS) => workOrdersQuery(api, VIEW_FILTERS[view]);

/** All work in progress, most urgent first: the server has no filter for what awaits inspection. */
export const inProgressQuery = (api: WorkOrdersClient) =>
  queryOptions({
    queryKey: [...DATA, 'in-progress'],
    queryFn: ({ signal }) => allPages<WorkOrder>((cursor) => body(api.GET('/work-orders', { params: { query: { status: ['in_progress'], sort: 'urgent', cursor, limit: 100 } }, signal }))),
  });

/** Work by process and stock, over all pages of the list with the same filters. */
export const groupsQuery = (api: WorkOrdersClient, { status, assignee }: WorkOrderFilters) =>
  queryOptions({
    queryKey: [...DATA, 'groups', { status, assignee }],
    queryFn: async ({ signal }) => (await body(api.GET('/work-order-groups', { params: { query: { status, assignee } }, signal }))).items,
  });

/** How much each person has to do. */
export const workloadQuery = (api: WorkOrdersClient) =>
  queryOptions({ queryKey: [...DATA, 'workload'], queryFn: ({ signal }) => body(api.GET('/assignee-workload', { signal })) });

/** The latest ones, for what was filled in before. */
export const recentWorkOrdersQuery = (api: WorkOrdersClient) =>
  queryOptions({
    queryKey: [...DATA, 'recent'],
    queryFn: async ({ signal }) => (await body(api.GET('/work-orders', { params: { query: { limit: 100 } }, signal }))).items,
    staleTime: 5 * 60_000,
  });

export const STOCK_PARTS = 20;

/** Stock in the parts catalog. The server searches it; the app never asks the catalog itself. */
export const stockPartsQuery = (api: WorkOrdersClient, query: string) =>
  queryOptions({
    queryKey: ['work-orders', 'stock-parts', query],
    queryFn: async ({ signal }) => (await body(api.GET('/stock-parts', { params: { query: { query: query || undefined, limit: STOCK_PARTS } }, signal }))).items,
    retry: false,
  });

/** How stock was written before. */
export const stockSpecsQuery = (api: WorkOrdersClient, query: string) =>
  queryOptions({
    queryKey: ['work-orders', 'stock-specs', query],
    queryFn: async ({ signal }) => (await body(api.GET('/stock-specs', { params: { query: { query: query || undefined, limit: 20 } }, signal }))).items,
    retry: false,
  });

export const workOrderQuery = (api: WorkOrdersClient, id: string) =>
  queryOptions({
    queryKey: [...DATA, 'one', id],
    queryFn: ({ signal }) => body(api.GET('/work-orders/{id}', { params: { path: { id } }, signal })),
  });

export const recordsQuery = (api: WorkOrdersClient, id: string) =>
  queryOptions({
    queryKey: [...DATA, 'records', id],
    queryFn: async ({ signal }) => (await body(api.GET('/work-orders/{id}/records', { params: { path: { id } }, signal }))).items,
  });

export const eventsQuery = (api: WorkOrdersClient, id: string) =>
  infiniteQueryOptions({
    queryKey: [...DATA, 'events', id],
    queryFn: ({ signal, pageParam }) => body(api.GET('/work-orders/{id}/events', { params: { path: { id }, query: { cursor: pageParam, limit: 20 } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
  });

export const ordersQuery = (api: WorkOrdersClient, filters: OrderFilters, cursor?: string) =>
  queryOptions({
    queryKey: [...DATA, 'orders', filters, cursor],
    queryFn: ({ signal }) => body(api.GET('/orders', { params: { query: { ...filters, cursor, limit: PAGE } }, signal })),
  });

export const orderQuery = (api: WorkOrdersClient, id: string) =>
  queryOptions({
    queryKey: [...DATA, 'order', id],
    queryFn: ({ signal }) => body(api.GET('/orders/{id}', { params: { path: { id } }, signal })),
  });

/** A change of orders, work orders or outsource jobs. All of them are read again, also after a refusal: then what is on screen is probably old. */
export function useDataMutation<V, R>(run: (api: WorkOrdersClient, input: V) => Promise<R>, keep?: (client: QueryClient, api: WorkOrdersClient, result: R) => void) {
  const api = useWorkOrders();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: V) => run(api, input),
    onSuccess: (result) => keep?.(client, api, result),
    onSettled: () => void client.invalidateQueries({ queryKey: DATA }),
  });
}

const keepWorkOrder = (client: QueryClient, api: WorkOrdersClient, w: WorkOrder) => void client.setQueryData(workOrderQuery(api, w.id).queryKey, w);
/** The path and the version every change of a work order names. */
const at = ({ id, version }: WorkOrder) => ({ params: { path: { id }, header: ifMatch(version) } });

export const useCreateOrder = () => useDataMutation((api, order: OrderCreate) => body(api.POST('/orders', { body: order })));

export const useRenameOrder = () =>
  useDataMutation((api, { order: { id, version }, title }: { order: OrderSummary; title: string }) =>
    body(api.PATCH('/orders/{id}', { params: { path: { id }, header: ifMatch(version) }, body: { title } })),
  );

export const useUpdateWorkOrder = () =>
  useDataMutation((api, { base, patch }: { base: WorkOrder; patch: WorkOrderPatch }) => body(api.PATCH('/work-orders/{id}', { ...at(base), body: patch })), keepWorkOrder);

export const useAcceptWorkOrder = () =>
  useDataMutation((api, { base, patch }: { base: WorkOrder; patch: WorkOrderAccept }) => body(api.POST('/work-orders/{id}/accept', { ...at(base), body: patch })), keepWorkOrder);

/** The steps that need nothing but a click. */
export const useStep = () =>
  useDataMutation((api, { base, step }: { base: WorkOrder; step: 'start' | 'resubmit' }) =>
    body(step === 'start' ? api.POST('/work-orders/{id}/start', at(base)) : api.POST('/work-orders/{id}/resubmit', at(base))), keepWorkOrder);

/** Accepts or changes several work orders the same way, all or none. */
export const useBatch = () =>
  useDataMutation((api, { workOrders, set, accept }: { workOrders: WorkOrder[]; set: BatchSet; accept: boolean }) => {
    const items = workOrders.map(({ id, version }) => ({ id, version }));
    return body(accept ? api.POST('/work-orders/batch-accept', { body: { items, set } }) : api.POST('/work-orders/batch-update', { body: { items, set } }));
  });

export type ReasonStep = 'return' | 'closeShort' | 'reopen' | 'cancel';

export const useReasonStep = () =>
  useDataMutation((api, { base, step, reason }: { base: WorkOrder; step: ReasonStep; reason: string }) => {
    const init = { ...at(base), body: { reason } };
    switch (step) {
      case 'return':
        return body(api.POST('/work-orders/{id}/return', init));
      case 'closeShort':
        return body(api.POST('/work-orders/{id}/close-short', init));
      case 'reopen':
        return body(api.POST('/work-orders/{id}/reopen', init));
      case 'cancel':
        return body(api.POST('/work-orders/{id}/cancel', { ...at(base), body: reason ? { reason } : {} }));
    }
  }, keepWorkOrder);

/** Reports made at the same time do not get in each other's way, so this sends no version. */
export const useAddRecord = (id: string) =>
  useDataMutation((api, record: RecordCreate) => body(api.POST('/work-orders/{id}/records', { params: { path: { id } }, body: record })), (client, api, r) => keepWorkOrder(client, api, r.workOrder));

export const useVoidRecord = () =>
  useDataMutation((api, { base, record, reason }: { base: WorkOrder; record: WorkOrderRecord; reason: string }) =>
    body(api.POST('/work-orders/{id}/records/{recordId}/void', { params: { path: { id: base.id, recordId: record.id }, header: ifMatch(base.version) }, body: { reason } })), (client, api, r) => keepWorkOrder(client, api, r.workOrder));

/** Reads a work order from the server now, for someone whose version is old. */
export function useLoadWorkOrder(id: string) {
  const api = useWorkOrders();
  const client = useQueryClient();
  return () => client.fetchQuery({ ...workOrderQuery(api, id), staleTime: 0 });
}

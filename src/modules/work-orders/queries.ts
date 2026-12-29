import { infiniteQueryOptions, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { body, ifMatch, useWorkOrders, type OrderCreate, type OrderFilters, type OrderSummary, type RecordCreate, type WorkOrder, type WorkOrderAccept, type WorkOrderFilters, type WorkOrderPatch, type WorkOrderRecord, type WorkOrdersClient } from '../../api/work-orders/client';

/** Orders, work orders and what belongs to them. A change of one shows up in lists, orders and histories. */
const DATA = ['work-orders', 'data'];
const PAGE = 50;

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

/** A change of orders or work orders. All of them are read again, also after a refusal: then what is on screen is probably old. */
function useDataMutation<V, R>(run: (api: WorkOrdersClient, input: V) => Promise<R>, changed?: (result: R) => WorkOrder) {
  const api = useWorkOrders();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: V) => run(api, input),
    onSuccess: (result) => {
      const saved = changed?.(result);
      if (saved) client.setQueryData(workOrderQuery(api, saved.id).queryKey, saved);
    },
    onSettled: () => void client.invalidateQueries({ queryKey: DATA }),
  });
}

const itself = (w: WorkOrder) => w;
/** The path and the version every change of a work order names. */
const at = ({ id, version }: WorkOrder) => ({ params: { path: { id }, header: ifMatch(version) } });

export const useCreateOrder = () => useDataMutation((api, order: OrderCreate) => body(api.POST('/orders', { body: order })));

export const useRenameOrder = () =>
  useDataMutation((api, { order: { id, version }, title }: { order: OrderSummary; title: string }) =>
    body(api.PATCH('/orders/{id}', { params: { path: { id }, header: ifMatch(version) }, body: { title } })),
  );

export const useUpdateWorkOrder = () =>
  useDataMutation((api, { base, patch }: { base: WorkOrder; patch: WorkOrderPatch }) => body(api.PATCH('/work-orders/{id}', { ...at(base), body: patch })), itself);

export const useAcceptWorkOrder = () =>
  useDataMutation((api, { base, patch }: { base: WorkOrder; patch: WorkOrderAccept }) => body(api.POST('/work-orders/{id}/accept', { ...at(base), body: patch })), itself);

/** The steps that need nothing but a click. */
export const useStep = () =>
  useDataMutation((api, { base, step }: { base: WorkOrder; step: 'start' | 'resubmit' }) =>
    body(step === 'start' ? api.POST('/work-orders/{id}/start', at(base)) : api.POST('/work-orders/{id}/resubmit', at(base))), itself);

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
  }, itself);

/** Reports made at the same time do not get in each other's way, so this sends no version. */
export const useAddRecord = (id: string) =>
  useDataMutation((api, record: RecordCreate) => body(api.POST('/work-orders/{id}/records', { params: { path: { id } }, body: record })), (r) => r.workOrder);

export const useVoidRecord = () =>
  useDataMutation((api, { base, record, reason }: { base: WorkOrder; record: WorkOrderRecord; reason: string }) =>
    body(api.POST('/work-orders/{id}/records/{recordId}/void', { params: { path: { id: base.id, recordId: record.id }, header: ifMatch(base.version) }, body: { reason } })), (r) => r.workOrder);

/** Reads a work order from the server now, for someone whose version is old. */
export function useLoadWorkOrder(id: string) {
  const api = useWorkOrders();
  const client = useQueryClient();
  return () => client.fetchQuery({ ...workOrderQuery(api, id), staleTime: 0 });
}

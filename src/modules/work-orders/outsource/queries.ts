import { infiniteQueryOptions, queryOptions, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { body, ifMatch, useWorkOrders, type OutsourceJob, type OutsourceJobCreate, type OutsourceJobFilters, type OutsourceJobPatch, type OutsourceJobReceive, type OutsourceJobSetStage, type OutsourceJobWorkOrders, type WorkOrdersClient } from '../../../api/work-orders/client';
import { DATA, PAGE, useDataMutation } from '../queries';
import { vendorsOf } from './form';

export const outsourceJobsQuery = (api: WorkOrdersClient, filters: OutsourceJobFilters, cursor?: string) =>
  queryOptions({
    queryKey: [...DATA, 'outsource-jobs', filters, cursor],
    queryFn: ({ signal }) => body(api.GET('/outsource-jobs', { params: { query: { ...filters, cursor, limit: PAGE } }, signal })),
  });

export const outsourceJobQuery = (api: WorkOrdersClient, id: string) =>
  queryOptions({
    queryKey: [...DATA, 'outsource-job', id],
    queryFn: ({ signal }) => body(api.GET('/outsource-jobs/{id}', { params: { path: { id } }, signal })),
  });

/** The vendors of the latest jobs, as there is no list of vendors. */
export const vendorsQuery = (api: WorkOrdersClient) =>
  queryOptions({
    queryKey: [...DATA, 'vendors'],
    queryFn: async ({ signal }) => vendorsOf((await body(api.GET('/outsource-jobs', { params: { query: { limit: 100 } }, signal }))).items),
  });

export const outsourceJobEventsQuery = (api: WorkOrdersClient, id: string) =>
  infiniteQueryOptions({
    queryKey: [...DATA, 'outsource-job-events', id],
    queryFn: ({ signal, pageParam }) => body(api.GET('/outsource-jobs/{id}/events', { params: { path: { id }, query: { cursor: pageParam, limit: 20 } }, signal })),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor,
  });

const keepJob = (client: QueryClient, api: WorkOrdersClient, job: OutsourceJob) => void client.setQueryData(outsourceJobQuery(api, job.id).queryKey, job);
const at = ({ id, version }: OutsourceJob) => ({ params: { path: { id }, header: ifMatch(version) } });

export const useCreateOutsourceJob = () => useDataMutation((api, job: OutsourceJobCreate) => body(api.POST('/outsource-jobs', { body: job })), keepJob);

export const useUpdateOutsourceJob = () =>
  useDataMutation((api, { base, patch }: { base: OutsourceJob; patch: OutsourceJobPatch }) => body(api.PATCH('/outsource-jobs/{id}', { ...at(base), body: patch })), keepJob);

export const useSetStage = () =>
  useDataMutation((api, { base, ...to }: { base: OutsourceJob } & OutsourceJobSetStage) => body(api.POST('/outsource-jobs/{id}/set-stage', { ...at(base), body: to })), keepJob);

export const useChangeWorkOrders = () =>
  useDataMutation((api, { base, ...lists }: { base: OutsourceJob } & OutsourceJobWorkOrders) => body(api.POST('/outsource-jobs/{id}/work-orders', { ...at(base), body: lists })), keepJob);

/** Like a report of production, this sends no version. */
export const useReceive = (id: string) =>
  useDataMutation((api, received: OutsourceJobReceive) => body(api.POST('/outsource-jobs/{id}/receive', { params: { path: { id } }, body: received })), (client, api, r) => keepJob(client, api, r.outsourceJob));

export const useCancelJob = () =>
  useDataMutation((api, { base, reason }: { base: OutsourceJob; reason: string }) => body(api.POST('/outsource-jobs/{id}/cancel', { ...at(base), body: reason ? { reason } : {} })), keepJob);

/** Reads a job from the server now, for someone whose version is old. */
export function useLoadOutsourceJob(id: string) {
  const api = useWorkOrders();
  const client = useQueryClient();
  return () => client.fetchQuery({ ...outsourceJobQuery(api, id), staleTime: 0 });
}

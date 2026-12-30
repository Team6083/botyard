import createClient, { type Client } from 'openapi-fetch';
import { createContext, useContext } from 'react';
import type { components, operations, paths } from './schema';

export { allPages, body, ifMatch } from '../client';

type Schemas = components['schemas'];
export type Actor = Schemas['Actor'];
export type BatchSet = Schemas['BatchSet'];
export type Binding = Schemas['Binding'];
export type Fulfillment = Schemas['Fulfillment'];
export type ManualItem = Schemas['ManualItem'];
export type Me = Schemas['Me'];
export type Order = Schemas['Order'];
export type OrderCreate = Schemas['OrderCreate'];
export type OrderSummary = Schemas['OrderSummary'];
export type OutsourceJob = Schemas['OutsourceJob'];
export type OutsourceJobCreate = Schemas['OutsourceJobCreate'];
export type OutsourceJobEvent = Schemas['OutsourceJobEvent'];
export type OutsourceJobPatch = Schemas['OutsourceJobPatch'];
export type OutsourceJobReceive = Schemas['OutsourceJobReceive'];
export type OutsourceJobSetStage = Schemas['OutsourceJobSetStage'];
export type OutsourceJobSummary = Schemas['OutsourceJobSummary'];
export type OutsourceJobWorkOrders = Schemas['OutsourceJobWorkOrders'];
export type OutsourceStage = Schemas['OutsourceStage'];
export type Priority = Schemas['Priority'];
export type Process = Schemas['Process'];
export type RecordCreate = Schemas['RecordCreate'];
export type RoleKey = Schemas['RoleKey'];
export type Scope = Schemas['Scope'];
export type WorkOrder = Schemas['WorkOrder'];
export type WorkOrderAccept = Schemas['WorkOrderAccept'];
export type WorkOrderEvent = Schemas['Event'];
export type WorkOrderGroup = Schemas['WorkOrderGroup'];
export type WorkOrderPatch = Schemas['WorkOrderPatch'];
export type WorkOrderRecord = Schemas['Record'];
export type WorkOrderStatus = Schemas['WorkOrderStatus'];
export type Workshop = Schemas['Workshop'];
export type WorkOrderFilters = NonNullable<operations['listWorkOrders']['parameters']['query']>;
export type OutsourceJobFilters = NonNullable<operations['listOutsourceJobs']['parameters']['query']>;
export type OrderFilters = NonNullable<operations['listOrders']['parameters']['query']>;

export type WorkOrdersClient = Client<paths>;

/** The typed work-orders client. `fetch` throws an ApiError for every failure (see createAuthedFetch). */
export function createWorkOrdersClient(baseUrl: string, fetch: (request: Request) => Promise<Response>): WorkOrdersClient {
  return createClient<paths>({
    baseUrl: new URL('/api/v1', baseUrl).toString(),
    fetch,
    // Lists are sent as one value, status=a,b.
    querySerializer: { array: { style: 'form', explode: false } },
  });
}

/** Null when this deployment has no work-orders service. */
export const WorkOrdersContext = createContext<WorkOrdersClient | null>(null);

export function useWorkOrders(): WorkOrdersClient {
  const client = useContext(WorkOrdersContext);
  if (!client) throw new Error('WorkOrdersContext missing');
  return client;
}

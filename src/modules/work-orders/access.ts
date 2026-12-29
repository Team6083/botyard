import { allPages, body, ifMatch, type Binding, type RoleKey, type WorkOrdersClient, type Workshop } from '../../api/work-orders/client';
import { nameProfile } from '../../api/personName';
import type { AccessSource, PeopleSearch } from '../projects/access';

// The contract lists the keys a request may carry; which ones exist is what the server says in GET /roles.
const asKeys = (roles: string[]) => roles as RoleKey[];

/** Only for those who may manage work orders or members. */
export const peopleSearch = (api: WorkOrdersClient): PeopleSearch => (query) => ({
  queryKey: ['work-orders', 'users', query],
  queryFn: async ({ signal }) =>
    (await body(api.GET('/users', { params: { query: { query: query || undefined, limit: 20 } }, signal }))).items.map((u) => ({ ...nameProfile(u), id: u.id, email: u.email })),
});

/** Access kept by work-orders, for one workshop. */
export function workshopAccess(api: WorkOrdersClient, { key, name }: Workshop): AccessSource {
  const one = (b: { id: string; version: number }) => ({ params: { path: { key, bindingId: b.id }, header: ifMatch(b.version) } });
  return {
    name,
    help: 'work-orders:accessHelp',
    roleTexts: 'work-orders',
    defaultRoles: ['maker'],
    affects: ['work-orders'],
    roles: {
      queryKey: ['work-orders', 'roles'],
      queryFn: async ({ signal }) => (await body(api.GET('/roles', { signal }))).items,
    },
    people: peopleSearch(api),
    bindings: {
      queryKey: ['work-orders', 'bindings', key],
      queryFn: ({ signal }) => allPages<Binding>((cursor) => body(api.GET('/workshops/{key}/bindings', { params: { path: { key }, query: { cursor, limit: 100 } }, signal }))),
    },
    create: ({ roles, ...rest }) => body(api.POST('/workshops/{key}/bindings', { params: { path: { key } }, body: { ...rest, roles: asKeys(roles) } })),
    setRoles: (binding, roles) => body(api.PATCH('/workshops/{key}/bindings/{bindingId}', { ...one(binding), body: { roles: asKeys(roles) } })),
    remove: (binding): Promise<unknown> => body(api.DELETE('/workshops/{key}/bindings/{bindingId}', one(binding))),
  };
}

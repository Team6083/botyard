import { allPages, body, ifMatch, type Binding, type PartNumbersClient, type RoleKey } from '../../api/part-numbers/client';
import { nameProfile } from '../../api/personName';
import type { AccessBinding, AccessSource, NewBinding } from './access';

/** Where access is given: a whole organization, or one project of it. */
export interface BindingScope {
  org: string;
  proj?: string;
  /** Its name, for the user. */
  name: string;
}

// The contract lists the keys a request may carry; which ones exist is what the server says in GET /roles.
const asKeys = (roles: string[]) => roles as RoleKey[];

/** Access kept by part-numbers. The same four calls exist for organizations and for projects. */
export function projectAccess(api: PartNumbersClient, { org, proj, name }: BindingScope): AccessSource {
  const project = proj === undefined ? undefined : { org, proj };
  return {
    name,
    help: project ? 'projects:accessProjectHelp' : 'projects:accessOrgHelp',
    roleTexts: 'projects',
    defaultRoles: ['viewer'],
    affects: ['part-numbers'],
    roles: {
      queryKey: ['part-numbers', 'roles'],
      queryFn: async ({ signal }) => (await body(api.GET('/roles', { signal }))).items,
    },
    people: (query) => ({
      queryKey: ['part-numbers', 'users', query],
      queryFn: async ({ signal }) =>
        (await body(api.GET('/users', { params: { query: { query: query || undefined, limit: 20 } }, signal }))).items.map((u) => ({ ...nameProfile(u), id: u.id, email: u.email })),
    }),
    bindings: {
      queryKey: ['part-numbers', 'bindings', org, proj ?? ''],
      queryFn: ({ signal }) =>
        allPages<Binding>((cursor) => {
          const query = { cursor, limit: 100 };
          return project
            ? body(api.GET('/projects/{org}/{proj}/bindings', { params: { path: project, query }, signal }))
            : body(api.GET('/orgs/{org}/bindings', { params: { path: { org }, query }, signal }));
        }),
    },
    create: ({ roles, ...rest }: NewBinding) => {
      const binding = { ...rest, roles: asKeys(roles) };
      return project
        ? body(api.POST('/projects/{org}/{proj}/bindings', { params: { path: project }, body: binding }))
        : body(api.POST('/orgs/{org}/bindings', { params: { path: { org } }, body: binding }));
    },
    setRoles: ({ id: bindingId, version }: AccessBinding, roles: string[]) => {
      const header = ifMatch(version);
      const change = { roles: asKeys(roles) };
      return project
        ? body(api.PATCH('/projects/{org}/{proj}/bindings/{bindingId}', { params: { path: { ...project, bindingId }, header }, body: change }))
        : body(api.PATCH('/orgs/{org}/bindings/{bindingId}', { params: { path: { org, bindingId }, header }, body: change }));
    },
    remove: ({ id: bindingId, version }: AccessBinding): Promise<unknown> => {
      const header = ifMatch(version);
      return project
        ? body(api.DELETE('/projects/{org}/{proj}/bindings/{bindingId}', { params: { path: { ...project, bindingId }, header } }))
        : body(api.DELETE('/orgs/{org}/bindings/{bindingId}', { params: { path: { org, bindingId }, header } }));
    },
  };
}

import { queryOptions } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { allPages, body, ifMatch, type Binding, type BindingSubjectType, type PartNumbersClient, type Role, type RoleKey } from '../../api/part-numbers/client';

/** Where access is given: a whole organization, or one project of it. */
export interface BindingScope {
  org: string;
  proj?: string;
  /** Its name, for the user. */
  name: string;
}

export interface NewBinding {
  subjectType: BindingSubjectType;
  subject: string;
  /** Keys of roles from GET /roles. */
  roles: string[];
}

/** Every role there is, in the order they are offered. */
export const rolesQuery = (api: PartNumbersClient) =>
  queryOptions({
    queryKey: ['part-numbers', 'roles'],
    queryFn: async ({ signal }) => (await body(api.GET('/roles', { signal }))).items,
  });

/** What to call a role and how to explain it: translated for the built-in roles the app knows, else the server's name. */
export function useRoleText() {
  const { t, i18n } = useTranslation('projects');
  return (key: string, role?: Role): { name: string; help?: string } =>
    role?.builtIn !== false && i18n.exists(`projects:roles.${key}`)
      ? { name: t(`roles.${key}`), help: t(`roleHelp.${key}`) }
      : { name: role?.name || key };
}

// The contract lists the keys a request may carry; which ones exist is what the server says in GET /roles.
const asKeys = (roles: string[]) => roles as RoleKey[];

/** The same four calls exist for organizations and for projects. */
export function bindingsApi(api: PartNumbersClient, { org, proj }: BindingScope) {
  const project = proj === undefined ? undefined : { org, proj };
  return {
    list: queryOptions({
      queryKey: ['part-numbers', 'bindings', org, proj ?? ''],
      queryFn: ({ signal }) =>
        allPages<Binding>((cursor) => {
          const query = { cursor, limit: 100 };
          return project
            ? body(api.GET('/projects/{org}/{proj}/bindings', { params: { path: project, query }, signal }))
            : body(api.GET('/orgs/{org}/bindings', { params: { path: { org }, query }, signal }));
        }),
    }),
    create: ({ roles, ...rest }: NewBinding) => {
      const binding = { ...rest, roles: asKeys(roles) };
      return project
        ? body(api.POST('/projects/{org}/{proj}/bindings', { params: { path: project }, body: binding }))
        : body(api.POST('/orgs/{org}/bindings', { params: { path: { org } }, body: binding }));
    },
    setRoles: ({ id: bindingId, version }: Binding, roles: string[]) => {
      const header = ifMatch(version);
      const change = { roles: asKeys(roles) };
      return project
        ? body(api.PATCH('/projects/{org}/{proj}/bindings/{bindingId}', { params: { path: { ...project, bindingId }, header }, body: change }))
        : body(api.PATCH('/orgs/{org}/bindings/{bindingId}', { params: { path: { org, bindingId }, header }, body: change }));
    },
    remove: ({ id: bindingId, version }: Binding): Promise<unknown> => {
      const header = ifMatch(version);
      return project
        ? body(api.DELETE('/projects/{org}/{proj}/bindings/{bindingId}', { params: { path: { ...project, bindingId }, header } }))
        : body(api.DELETE('/orgs/{org}/bindings/{bindingId}', { params: { path: { org, bindingId }, header } }));
    },
  };
}

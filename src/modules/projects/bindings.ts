import { queryOptions } from '@tanstack/react-query';
import { allPages, body, ifMatch, type Binding, type BindingSubjectType, type PartNumbersClient, type Role } from '../../api/part-numbers/client';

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
  role: Role;
}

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
    create: (binding: NewBinding) =>
      project
        ? body(api.POST('/projects/{org}/{proj}/bindings', { params: { path: project }, body: binding }))
        : body(api.POST('/orgs/{org}/bindings', { params: { path: { org } }, body: binding })),
    setRole: ({ id: bindingId, version }: Binding, role: Role) => {
      const header = ifMatch(version);
      return project
        ? body(api.PATCH('/projects/{org}/{proj}/bindings/{bindingId}', { params: { path: { ...project, bindingId }, header }, body: { role } }))
        : body(api.PATCH('/orgs/{org}/bindings/{bindingId}', { params: { path: { org, bindingId }, header }, body: { role } }));
    },
    remove: ({ id: bindingId, version }: Binding): Promise<unknown> => {
      const header = ifMatch(version);
      return project
        ? body(api.DELETE('/projects/{org}/{proj}/bindings/{bindingId}', { params: { path: { ...project, bindingId }, header } }))
        : body(api.DELETE('/orgs/{org}/bindings/{bindingId}', { params: { path: { org, bindingId }, header } }));
    },
  };
}

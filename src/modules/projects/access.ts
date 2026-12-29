import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import type { ComboboxMember } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import type { subjectName } from '../../api/personName';

export type SubjectType = 'user' | 'group' | 'realm_role' | 'client_role';

/** Someone's roles in one place, as every backend describes them. */
export interface AccessBinding {
  id: string;
  subjectType: SubjectType;
  subjectDisplay: string;
  subjectProfile?: Parameters<typeof subjectName>[0]['subjectProfile'];
  /** Keys of roles. */
  roles: string[];
  createdBy: { name: string; profile?: Parameters<typeof subjectName>[0]['subjectProfile'] };
  version: number;
}

export interface AccessRole {
  key: string;
  name: string;
  builtIn: boolean;
}

export interface NewBinding {
  subjectType: SubjectType;
  subject: string;
  roles: string[];
}

interface Read<T> {
  queryKey: QueryKey;
  queryFn: (context: { signal: AbortSignal }) => Promise<T[]>;
}

/** Finds people by the start of their name or email. */
export type PeopleSearch = (query: string) => Read<ComboboxMember>;

/** A place where access is given, and the backend that keeps it. */
export interface AccessSource {
  /** Its name, for the user. */
  name: string;
  /** Says what access here covers. */
  help: string;
  /** The i18n namespace that has `roles.<key>` and `roleHelp.<key>` for the built-in roles. */
  roleTexts: string;
  /** The roles a new binding starts with. */
  defaultRoles: string[];
  roles: Read<AccessRole>;
  bindings: Read<AccessBinding>;
  people: PeopleSearch;
  create: (binding: NewBinding) => Promise<unknown>;
  setRoles: (binding: AccessBinding, roles: string[]) => Promise<unknown>;
  remove: (binding: AccessBinding) => Promise<unknown>;
  /** Everything a change of access may change, such as what the user may do. */
  affects: QueryKey;
}

/** What to call a role and how to explain it: translated for the built-in roles the app knows, else the server's name. */
export function useRoleText(namespace: string) {
  const { t, i18n } = useTranslation();
  return (key: string, role?: AccessRole): { name: string; help?: string } =>
    role?.builtIn !== false && i18n.exists(`${namespace}:roles.${key}`)
      ? { name: t(`${namespace}:roles.${key}`), help: t(`${namespace}:roleHelp.${key}`) }
      : { name: role?.name || key };
}

/** A change of access. Reads everything it may affect again, also after a refusal: then the data on screen is probably old. */
export function useAccessMutation<V>({ affects }: AccessSource, run: (input: V) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: run, onSettled: () => void client.invalidateQueries({ queryKey: affects }) });
}

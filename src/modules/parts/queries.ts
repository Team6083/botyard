import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isVersionConflict } from '../../api/errors';
import { body, ifMatch, usePartNumbers, type Item, type ItemCreate, type ItemUpdate, type PartNumbersClient, type Project } from '../../api/part-numbers/client';
import { useSession } from '../../auth/useSession';
import { useProject } from '../projects/useProject';

type ProjectKey = Pick<Project, 'orgKey' | 'key'>;

/** Every item of the project, obsolete ones included. All item pages work from this one list. */
export const itemsQuery = (api: PartNumbersClient, { orgKey: org, key: proj }: ProjectKey) =>
  queryOptions({
    queryKey: ['part-numbers', 'projects', org, proj, 'items'],
    queryFn: async ({ signal }) => (await body(api.GET('/projects/{org}/{proj}/items', { params: { path: { org, proj } }, signal }))).items,
  });

/** The active materials, for a choice. Needs a signed-in user. */
export const activeMaterialsQuery = (api: PartNumbersClient) =>
  queryOptions({
    queryKey: ['part-numbers', 'materials', 'active'],
    queryFn: async ({ signal }) => (await body(api.GET('/materials', { params: { query: { status: 'active' } }, signal }))).items,
  });

/** Every material, retired ones too, for names. Only for signed-in users; `data` stays undefined for others. */
export function useMaterials() {
  const api = usePartNumbers();
  const { user } = useSession();
  return useQuery({
    queryKey: ['part-numbers', 'materials', 'all'],
    queryFn: async ({ signal }) => (await body(api.GET('/materials', { signal }))).items,
    enabled: !!user,
  });
}

/**
 * A change of the project's items. A change can move folders and numbers of other items, and a version conflict means
 * the list is old, so both reload the project's data; the saved item is put in the list at once.
 */
function useItemMutation<V>(run: (api: PartNumbersClient, input: V) => Promise<Item>) {
  const api = usePartNumbers();
  const project = useProject();
  const client = useQueryClient();
  const { queryKey } = itemsQuery(api, project);
  // The project's key, so the BOM of a moved or renamed item reloads too.
  const reload = () => client.invalidateQueries({ queryKey: queryKey.slice(0, -1) });
  return useMutation({
    mutationFn: (input: V) => run(api, input),
    onSuccess: (saved) => {
      client.setQueryData(queryKey, (items) => items && [...items.filter((i) => i.id !== saved.id), saved]);
      void reload();
    },
    onError: (error) => {
      if (isVersionConflict(error)) void reload();
    },
  });
}

export function useCreateItem() {
  const { orgKey: org, key: proj } = useProject();
  return useItemMutation((api, item: ItemCreate) => body(api.POST('/projects/{org}/{proj}/items', { params: { path: { org, proj } }, body: item })));
}

export function useUpdateItem() {
  return useItemMutation((api, { item, patch }: { item: Item; patch: ItemUpdate }) =>
    body(api.PATCH('/items/{itemId}', { params: { path: { itemId: item.id }, header: ifMatch(item.version) }, body: patch })),
  );
}

/** Marks an active item obsolete, or restores an obsolete one. */
export function useSetObsolete() {
  return useItemMutation((api, { item, obsolete }: { item: Item; obsolete: boolean }) => {
    const init = { params: { path: { itemId: item.id }, header: ifMatch(item.version) } };
    return body(obsolete ? api.POST('/items/{itemId}/obsolete', init) : api.POST('/items/{itemId}/restore', init));
  });
}

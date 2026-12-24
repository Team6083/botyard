import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { body, usePartNumbers, type PartNumbersClient, type Project } from '../../api/part-numbers/client';
import { useSession } from '../../auth/useSession';
import { useProject } from '../projects/useProject';

type ProjectKey = Pick<Project, 'orgKey' | 'key'>;

const bomKey = ({ orgKey, key }: ProjectKey) => ['part-numbers', 'projects', orgKey, key, 'bom'] as const;

/** The reads of a project's BOM draft. All of them are reloaded after every change of the draft. */
export function bomQueries(api: PartNumbersClient, project: ProjectKey) {
  const path = { org: project.orgKey, proj: project.key };
  const key = bomKey(project);
  return {
    draft: queryOptions({
      queryKey: [...key, 'draft'],
      queryFn: ({ signal }) => body(api.GET('/projects/{org}/{proj}/bom', { params: { path }, signal })),
    }),
    lines: queryOptions({
      queryKey: [...key, 'lines'],
      queryFn: async ({ signal }) => (await body(api.GET('/projects/{org}/{proj}/bom/lines', { params: { path }, signal }))).items,
    }),
    totals: queryOptions({
      queryKey: [...key, 'totals'],
      queryFn: ({ signal }) => body(api.GET('/projects/{org}/{proj}/bom/totals', { params: { path }, signal })),
    }),
    overrides: queryOptions({
      queryKey: [...key, 'overrides'],
      queryFn: async ({ signal }) => (await body(api.GET('/projects/{org}/{proj}/bom/overrides', { params: { path }, signal }))).items,
    }),
    customParts: queryOptions({
      queryKey: [...key, 'custom-parts'],
      queryFn: async ({ signal }) => (await body(api.GET('/projects/{org}/{proj}/bom/custom-parts', { params: { path }, signal }))).items,
    }),
    spareRules: queryOptions({
      queryKey: [...key, 'spare-rules'],
      queryFn: async ({ signal }) => (await body(api.GET('/projects/{org}/{proj}/bom/spare-rules', { params: { path }, signal }))).items,
    }),
    releases: (cursor: string | undefined) =>
      queryOptions({
        queryKey: [...key, 'releases', 'page', cursor ?? ''],
        queryFn: ({ signal }) => body(api.GET('/projects/{org}/{proj}/bom/releases', { params: { path, query: { cursor, limit: 50 } }, signal })),
      }),
    release: (releaseNo: number) =>
      queryOptions({
        queryKey: [...key, 'releases', releaseNo],
        queryFn: ({ signal }) => body(api.GET('/projects/{org}/{proj}/bom/releases/{releaseNo}', { params: { path: { ...path, releaseNo } }, signal })),
        // Never changes.
        staleTime: Infinity,
      }),
  };
}

export function useBomQueries() {
  return bomQueries(usePartNumbers(), useProject());
}

/**
 * A change of the draft. Whatever the answer, the draft is read again: a success raises its version and can change
 * every total, and most refusals mean someone else changed it.
 */
export function useBomMutation<V, R>(run: (api: PartNumbersClient, path: { org: string; proj: string }, input: V) => Promise<R>) {
  const api = usePartNumbers();
  const project = useProject();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: V) => run(api, { org: project.orgKey, proj: project.key }, input),
    onSettled: () => void client.invalidateQueries({ queryKey: bomKey(project) }),
  });
}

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

/** Every partbook category. Only for signed-in users; fails while partbook is down. */
export function useCategories() {
  const api = usePartNumbers();
  const { user } = useSession();
  return useQuery({
    queryKey: ['part-numbers', 'partbook', 'categories'],
    queryFn: async ({ signal }) => (await body(api.GET('/partbook/categories', { signal }))).items,
    enabled: !!user,
    staleTime: 5 * 60_000,
    // The error says partbook is down; the user retries when it matters.
    retry: false,
  });
}

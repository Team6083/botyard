import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { partNumbersBuild } from '../../api/builds';
import { hasCode } from '../../api/errors';
import { createAnonymousFetch } from '../../api/fetch';
import { body, usePartNumbers, type BomShareLink, type PartNumbersClient, type Project } from '../../api/part-numbers/client';
import { useSession } from '../../auth/useSession';
import { useProject } from '../projects/useProject';

type ProjectKey = Pick<Project, 'orgKey' | 'key'>;

/** A share link has no version: its ETag, sent back as it is, names this one link. */
export type ShareLink = BomShareLink & { etag: string };

const anonymousFetch = createAnonymousFetch(partNumbersBuild.record);

/** A release through its share link. */
export const sharedReleaseQuery = (api: PartNumbersClient, token: string) =>
  queryOptions({
    queryKey: ['part-numbers', 'shared', token],
    queryFn: ({ signal }) => body(api.GET('/shared/bom-releases/{token}', { params: { path: { token } }, signal, fetch: anonymousFetch })),
  });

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
      }),
    /** The share link of a release; null when it has none. Only for those who may manage it, others get a 403. */
    shareLink: (releaseNo: number) =>
      queryOptions({
        queryKey: [...key, 'releases', releaseNo, 'share-link'],
        queryFn: async ({ signal }): Promise<ShareLink | null> => {
          try {
            const { data, response } = await api.GET('/projects/{org}/{proj}/bom/releases/{releaseNo}/share-link', { params: { path: { ...path, releaseNo } }, signal });
            return { ...(data as BomShareLink), etag: response.headers.get('ETag') ?? '' };
          } catch (error) {
            if (hasCode(error, 'not_found')) return null;
            throw error;
          }
        },
      }),
  };
}

export function useBomQueries() {
  return bomQueries(usePartNumbers(), useProject());
}

/**
 * A change of the draft. Whatever the answer, the draft is read again: a success raises its version and can change
 * every total, and most refusals mean someone else changed it.
 *
 * `inline` is for edits in a table, where the next one can start before the last is saved: they run one at a time, each
 * done only when the draft is read again, so the next sends the version the last one made.
 */
export function useBomMutation<V, R>(run: (api: PartNumbersClient, path: { org: string; proj: string }, input: V) => Promise<R>, { inline = false } = {}) {
  const api = usePartNumbers();
  const project = useProject();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: V) => run(api, { org: project.orgKey, proj: project.key }, input),
    scope: inline ? { id: `bom ${project.id}` } : undefined,
    onSettled: () => {
      const reloaded = client.invalidateQueries({ queryKey: bomKey(project) });
      return inline ? reloaded : undefined;
    },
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

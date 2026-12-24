import { queryOptions } from '@tanstack/react-query';
import { allPages, body, type PartNumbersClient } from '../../api/part-numbers/client';

/** Projects live in part-numbers for now; when the platform core serves them, only this module changes. */
export const orgsQuery = (api: PartNumbersClient) =>
  queryOptions({
    queryKey: ['part-numbers', 'orgs'],
    queryFn: ({ signal }) => allPages((cursor) => body(api.GET('/orgs', { params: { query: { cursor, limit: 100 } }, signal }))),
  });

export const orgQuery = (api: PartNumbersClient, org: string) =>
  queryOptions({
    queryKey: ['part-numbers', 'orgs', org],
    queryFn: ({ signal }) => body(api.GET('/orgs/{org}', { params: { path: { org } }, signal })),
  });

export const projectsQuery = (api: PartNumbersClient) =>
  queryOptions({
    queryKey: ['part-numbers', 'projects'],
    queryFn: ({ signal }) => allPages((cursor) => body(api.GET('/projects', { params: { query: { cursor, limit: 100 } }, signal }))),
  });

export const projectQuery = (api: PartNumbersClient, org: string, proj: string) =>
  queryOptions({
    queryKey: ['part-numbers', 'projects', org, proj],
    queryFn: ({ signal }) => body(api.GET('/projects/{org}/{proj}', { params: { path: { org, proj } }, signal })),
  });

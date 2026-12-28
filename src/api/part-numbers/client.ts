import createClient, { type Client } from 'openapi-fetch';
import { createContext, useContext } from 'react';
import type { components, paths } from './schema';

type Schemas = components['schemas'];
export type Me = Schemas['Me'];
export type Org = Schemas['Org'];
export type Project = Schemas['Project'];
export type Scope = Schemas['Scope'];
export type Item = Schemas['Item'];
export type ItemType = Schemas['ItemType'];
export type ItemCreate = Schemas['ItemCreate'];
export type ItemUpdate = Schemas['ItemUpdate'];
export type Material = Schemas['Material'];
export type BomConflictLine = Schemas['BomConflictLine'];
export type BomDraft = Schemas['BomDraft'];
export type BomProblem = Schemas['BomProblem'];
export type BomChildKind = Schemas['BomChildKind'];
export type BomLine = Schemas['BomLine'];
export type BomTotals = Schemas['BomTotals'];
export type BomTotalsItem = Schemas['BomTotalsItem'];
export type BomTotalsPurchased = Schemas['BomTotalsPurchased'];
export type BomOverride = Schemas['BomOverride'];
export type BomRelease = Schemas['BomRelease'];
export type BomReleaseSummary = Schemas['BomReleaseSummary'];
export type BomShareLink = Schemas['BomShareLink'];
export type CustomPart = Schemas['CustomPart'];
export type SpareRule = Schemas['SpareRule'];
export type Binding = Schemas['Binding'];
export type BindingSubjectType = Schemas['BindingSubjectType'];
export type Role = Schemas['Role'];
export type RoleKey = Schemas['RoleKey'];
export type Visibility = Schemas['Visibility'];
export type PartbookCategory = Schemas['PartbookCategory'];

export type PartNumbersClient = Client<paths>;

/** The typed part-numbers client. `fetch` throws an ApiError for every failure (see createAuthedFetch). */
export function createPartNumbersClient(baseUrl: string, fetch: (request: Request) => Promise<Response>): PartNumbersClient {
  return createClient<paths>({ baseUrl: new URL('/api/v1', baseUrl).toString(), fetch });
}

export const PartNumbersContext = createContext<PartNumbersClient | null>(null);

export function usePartNumbers(): PartNumbersClient {
  const client = useContext(PartNumbersContext);
  if (!client) throw new Error('PartNumbersContext missing');
  return client;
}

/** The body of a successful answer. Failures were thrown by the client's fetch, so there always is one. */
export async function body<T>(call: Promise<{ data?: T }>): Promise<T> {
  return (await call).data as T;
}

/** The header every change of an existing resource sends: the version it was read at, as a strong ETag. */
export function ifMatch(version: number): { 'If-Match': string } {
  return { 'If-Match': `"${version}"` };
}

/** Every entry of a cursor-paged list. For lists that stay short, such as the projects a person can see. */
export async function allPages<T>(page: (cursor: string | undefined) => Promise<{ items: T[]; nextCursor?: string }>): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | undefined;
  do {
    const p = await page(cursor);
    out.push(...p.items);
    cursor = p.nextCursor;
  } while (cursor);
  return out;
}

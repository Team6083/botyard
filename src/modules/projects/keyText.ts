import { z } from 'zod';

/** The key of an organization or project. */
export const keyText = z.string().trim().min(1, 'common:fieldCodes.required').regex(/^([a-z0-9]{1,16})?$/, 'projects:keyInvalid');

/** What the prefixes of an organization's new projects start with; empty is allowed here. */
export const orgPrefixText = z.string().trim().regex(/^(?=.{0,23}$)([A-Za-z0-9]+(-[A-Za-z0-9]+)*)?$/, 'projects:orgPrefixInvalid');

/** The prefix the server gives a new project. */
export const defaultPrefix = (orgPrefix: string, projectKey: string) => `${orgPrefix}-${projectKey.toUpperCase()}`;

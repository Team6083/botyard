import { z } from 'zod';

/** The key of an organization or project. */
export const keyText = z.string().trim().min(1, 'common:fieldCodes.required').regex(/^([a-z0-9]{1,16})?$/, 'projects:keyInvalid');

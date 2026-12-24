import { ApiError } from '@team6083/ui';

/** Someone else changed the resource since it was read: any 412. */
export function isVersionConflict(error: unknown): boolean {
  return error instanceof ApiError && error.status === 412;
}

export function hasCode(error: unknown, code: string): error is ApiError {
  return error instanceof ApiError && error.code === code;
}

/** One entry of `details.fields` of a 400 invalid_request; `field` is a JSON path such as `items[2].name`. */
export interface FieldIssue {
  field: string;
  code: string;
}

export function fieldIssues(error: unknown): FieldIssue[] {
  if (!hasCode(error, 'invalid_request') || !Array.isArray(error.details.fields)) return [];
  return error.details.fields.flatMap((f: unknown) => {
    const { field, code } = (f ?? {}) as Partial<Record<keyof FieldIssue, unknown>>;
    return typeof field === 'string' ? [{ field, code: String(code ?? 'invalid') }] : [];
  });
}

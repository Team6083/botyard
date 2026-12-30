import { ApiError } from '@team6083/ui';
import { fieldIssues, type FieldIssue } from '../../../api/errors';

const NAMED = /^(?:workOrderIds|add|remove|items)\[(\d+)\](?:\.workOrderId)?$/;

/**
 * The work orders a refusal is about: those in `details.items` of a 409, and those a field error of a 400 names by
 * their place in the list that was sent. `rest` are the other field errors.
 */
export function refusedWorkOrders(error: unknown, sent: readonly string[] = []): { ids: string[]; rest: FieldIssue[] } {
  const items: unknown[] = error instanceof ApiError && Array.isArray(error.details.items) ? error.details.items : [];
  const ids = items.flatMap((i) => {
    const id = (i as { id?: unknown } | null)?.id;
    return typeof id === 'string' ? [id] : [];
  });
  const rest: FieldIssue[] = [];
  for (const issue of fieldIssues(error)) {
    const id = sent[Number(NAMED.exec(issue.field)?.[1] ?? NaN)];
    if (id === undefined) rest.push(issue);
    else ids.push(id);
  }
  return { ids: [...new Set(ids)], rest };
}

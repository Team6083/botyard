import type { DataPagination } from '@team6083/ui';
import { useState } from 'react';

/** Steps through a list the server pages by cursor. */
export function useCursorPages() {
  // The cursor of each page visited; the last one is the current page's.
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  return {
    cursor: cursors.at(-1),
    /** Undefined while everything fits on one page. */
    pagination: (nextCursor: string | undefined, loading: boolean): DataPagination | undefined =>
      nextCursor || cursors.length > 1
        ? {
            page: cursors.length,
            pageSize: 50,
            hasNext: nextCursor !== undefined,
            loading,
            onPageChange: (to) => setCursors((c) => (to > c.length ? [...c, nextCursor] : c.slice(0, to))),
          }
        : undefined,
  };
}

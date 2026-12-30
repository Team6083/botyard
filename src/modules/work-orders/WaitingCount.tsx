import { Badge, VisuallyHidden } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { WorkOrdersContext, type Scope, type WorkOrdersClient } from '../../api/work-orders/client';
import { useSession } from '../../auth/useSession';
import { inProgressQuery, meQuery, viewQuery, workshopsQuery } from './queries';
import { toInspect } from './rules';
import { viewerIn } from './useWorkshops';

/** How much waits for the user, in the navigation of every page: their own work, and what to review or inspect for those who do. Without an answer it shows nothing. */
export function WaitingCount() {
  const api = useContext(WorkOrdersContext);
  const { user } = useSession();
  return api && user ? <Count api={api} /> : null;
}

function Count({ api }: { api: WorkOrdersClient }) {
  const { t } = useTranslation('work-orders');
  const me = useQuery(meQuery(api)).data;
  const allowed = me?.allowed === true;
  const workshops = useQuery({ ...workshopsQuery(api), enabled: allowed }).data ?? [];
  const can = (scope: Scope) => workshops.some((w) => w.myScopes.includes(scope));
  const manages = can('work_orders:manage');
  const inspects = can('work_orders:inspect');
  const mine = useQuery({ ...viewQuery(api, 'mine'), enabled: allowed }).data;
  const review = useQuery({ ...viewQuery(api, 'review'), enabled: manages }).data;
  const inProgress = useQuery({ ...inProgressQuery(api), enabled: inspects }).data;
  const own = mine?.items.length ?? 0;
  const toReview = manages ? (review?.items.length ?? 0) : 0;
  // The user's own work is counted already.
  const inspect = me && inspects ? toInspect(inProgress ?? [], viewerIn({ me, workshops })).filter((w) => w.assignee?.id !== me.sub).length : 0;
  const total = own + toReview + inspect;
  if (total === 0) return null;
  const plus = (more: unknown) => (more ? '+' : '');
  const texts = [
    ...(own > 0 ? [t('assignedCount', { count: `${own}${plus(mine?.nextCursor)}` })] : []),
    ...(toReview > 0 ? [t('reviewCount', { count: `${toReview}${plus(review?.nextCursor)}` })] : []),
    ...(inspect > 0 ? [t('inspectCount', { count: inspect })] : []),
  ];
  return (
    <>
      <Badge ms="1" colorPalette="blue" variant="solid" aria-hidden>{`${total}${plus(mine?.nextCursor ?? (manages && review?.nextCursor))}`}</Badge>
      <VisuallyHidden>{` (${texts.join(t('separator'))})`}</VisuallyHidden>
    </>
  );
}

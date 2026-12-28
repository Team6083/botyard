import { Button, Skeleton, Stack } from '@chakra-ui/react';
import type { UseQueryResult } from '@tanstack/react-query';
import { isMissingRole, NoAccessPage } from '@team6083/ui';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { hasCode } from '../api/errors';
import { useSession } from '../auth/useSession';
import { NotFoundPage } from '../pages/NotFoundPage';
import { ErrorAlert } from './ErrorAlert';

/** First load of a page. */
export function PageSkeleton() {
  return (
    <Stack gap="4">
      <Skeleton h="8" w="64" maxW="full" />
      <Skeleton h="40" />
    </Stack>
  );
}

/** For a signed-in user the server does not let in at all. */
export function NoAccess() {
  const { t } = useTranslation();
  const { signOut } = useSession();
  return <NoAccessPage actions={<Button size="sm" variant="outline" onClick={signOut}>{t('auth.signOut')}</Button>} />;
}

/** A page whose main data could not be read. */
export function PageError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  if (isMissingRole(error)) return <NoAccess />;
  if (hasCode(error, 'not_found')) return <NotFoundPage />;
  // The sign-in is already on its way.
  if (hasCode(error, 'unauthenticated')) return <PageSkeleton />;
  return <ErrorAlert error={error} onRetry={onRetry} />;
}

/** What a page shows until all of its queries have data: the first error, or the skeleton. Null once they do. */
export function pageState(...queries: UseQueryResult[]): ReactElement | null {
  const failed = queries.find((q) => q.isError && q.data === undefined);
  if (failed) return <PageError error={failed.error} onRetry={() => void failed.refetch()} />;
  return queries.some((q) => q.data === undefined) ? <PageSkeleton /> : null;
}

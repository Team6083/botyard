import { Button, Skeleton, Stack } from '@chakra-ui/react';
import { isMissingRole, NoAccessPage } from '@team6083/ui';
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

/** A page whose main data could not be read. */
export function PageError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useTranslation();
  const { signOut } = useSession();
  if (isMissingRole(error)) return <NoAccessPage actions={<Button size="sm" variant="outline" onClick={signOut}>{t('auth.signOut')}</Button>} />;
  if (hasCode(error, 'not_found')) return <NotFoundPage />;
  // The sign-in is already on its way.
  if (hasCode(error, 'unauthenticated')) return <PageSkeleton />;
  return <ErrorAlert error={error} onRetry={onRetry} />;
}

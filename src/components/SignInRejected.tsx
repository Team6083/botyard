import { Button } from '@chakra-ui/react';
import { StatusPage } from '@team6083/ui';
import { useTranslation } from 'react-i18next';

/** The user signed in, but a backend does not take the token; signing in again by itself would only loop. */
export function SignInRejected({ onSignIn, minH }: { onSignIn: () => void; minH?: string }) {
  const { t } = useTranslation();
  return (
    <StatusPage
      minH={minH}
      title={t('auth.rejected.title')}
      description={t('auth.rejected.body')}
      actions={<Button size="sm" onClick={onSignIn}>{t('auth.signInAgain')}</Button>}
    />
  );
}

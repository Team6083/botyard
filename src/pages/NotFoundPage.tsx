import { Button } from '@chakra-ui/react';
import { StatusPage } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <StatusPage
      title={t('notFound.title')}
      description={t('notFound.body')}
      actions={
        <Button size="sm" asChild>
          <Link to="/">{t('notFound.home')}</Link>
        </Button>
      }
    />
  );
}

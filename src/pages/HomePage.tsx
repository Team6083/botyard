import { StatusPage } from '@team6083/ui';
import { useTranslation } from 'react-i18next';

export function HomePage() {
  const { t } = useTranslation();
  return <StatusPage title={t('home.title')} description={t('home.body')} />;
}

import { Alert } from '@chakra-ui/react';
import { useTranslation } from 'react-i18next';

/** Tells the assignee why there is no button to start with: being assigned gives no role. */
export function NeedsMaker() {
  const { t } = useTranslation('work-orders');
  return (
    <Alert.Root status="warning">
      <Alert.Indicator />
      <Alert.Description>{t('needsMaker')}</Alert.Description>
    </Alert.Root>
  );
}

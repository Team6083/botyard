import { Progress, Stack, Text } from '@chakra-ui/react';
import { useTranslation } from 'react-i18next';
import type { OrderSummary } from '../../api/work-orders/client';

/** How many of an order's work orders are completed. */
export function OrderProgress({ order: { progress } }: { order: OrderSummary }) {
  const { t } = useTranslation('work-orders');
  return (
    <Stack gap="1" minW="32">
      <Text>{t('progressOf', progress)}</Text>
      <Progress.Root size="xs" colorPalette="green" max={Math.max(progress.total, 1)} value={progress.completed} aria-label={t('progress')}>
        <Progress.Track><Progress.Range /></Progress.Track>
      </Progress.Root>
    </Stack>
  );
}

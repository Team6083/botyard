import { Button, Card, Flex, HStack, Progress, Stack, Text } from '@chakra-ui/react';
import { useTranslation } from 'react-i18next';
import type { WorkOrder } from '../../api/work-orders/client';
import { primaryAction, STEPS, type Action, type Step } from './rules';

interface Props {
  workOrder: WorkOrder;
  /** What the viewer may do. */
  actions: readonly Action[];
  pending: boolean;
  onStep: (step: Step) => void;
}

/** How far the work is and what moves it on, with the usual next step standing out. */
export function ProgressCard({ workOrder: w, actions, pending, onStep }: Props) {
  const { t } = useTranslation('work-orders');
  const { counts } = w;
  const steps = STEPS.filter((s) => actions.includes(s));
  const primary = primaryAction(w, actions);
  // Totals over all inspections, which do not go down once the parts are fixed or replaced: next to what is still needed they would read as more work.
  const failed = (['rework', 'scrapped'] as const).filter((k) => counts[k] > 0).map((k) => `${t(`counts.${k}`)} ${counts[k]}`);
  return (
    <Card.Root>
      <Card.Body>
        <Stack gap="4">
          <Flex gap="4" wrap="wrap" justify="space-between" align="flex-end">
            <HStack gap="6" wrap="wrap" align="flex-end">
              <Figure label={t('passedOf')} value={`${counts.passed} / ${w.quantity}`} large />
              {(['awaitingInspection', 'remaining'] as const).map((k) => <Figure key={k} label={t(`counts.${k}`)} value={counts[k]} />)}
            </HStack>
            {steps.length > 0 && (
              <HStack wrap="wrap">
                {steps.map((s) => (
                  <Button key={s} variant={s === primary ? 'solid' : 'outline'} loading={pending && (s === 'start' || s === 'resubmit')} onClick={() => onStep(s)}>{t(`action.${s}`)}</Button>
                ))}
              </HStack>
            )}
          </Flex>
          {/* More than ordered may pass. */}
          <Progress.Root size="sm" colorPalette="green" max={w.quantity} value={Math.min(counts.passed, w.quantity)} aria-label={t('progress')}>
            <Progress.Track><Progress.Range /></Progress.Track>
          </Progress.Root>
          {failed.length > 0 && <Text textStyle="sm" color="fg.muted">{t('failedBefore', { results: failed.join(' · ') })}</Text>}
        </Stack>
      </Card.Body>
    </Card.Root>
  );
}

function Figure({ label, value, large }: { label: string; value: string | number; large?: boolean }) {
  return (
    <Stack gap="0">
      <Text textStyle="sm" color="fg.muted">{label}</Text>
      <Text textStyle={large ? '3xl' : 'xl'} fontWeight={large ? 'semibold' : undefined} fontVariantNumeric="tabular-nums">{value}</Text>
    </Stack>
  );
}

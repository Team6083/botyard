import { Badge } from '@chakra-ui/react';
import { useTranslation } from 'react-i18next';
import type { OutsourceJobSummary } from '../../../api/work-orders/client';
import { useTexts } from '../texts';
import { isConfirmed } from './rules';

const COLORS: Partial<Record<string, string>> = { ready: 'orange', received: 'cyan', closed: 'green' };

/** The stage, and whether the vendor is late. */
export function JobBadges({ job: { stage, overdue } }: { job: Pick<OutsourceJobSummary, 'stage' | 'overdue'> }) {
  const { t } = useTranslation('work-orders');
  const { known } = useTexts();
  return (
    <>
      <Badge colorPalette={COLORS[stage] ?? (isConfirmed(stage) ? 'purple' : undefined)}>{known('stage', stage)}</Badge>
      {overdue && <Badge colorPalette="red">{t('overdue')}</Badge>}
    </>
  );
}

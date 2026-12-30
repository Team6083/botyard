import { Badge } from '@chakra-ui/react';
import { useTranslation } from 'react-i18next';
import type { WorkOrder } from '../../api/work-orders/client';
import { useTexts } from './texts';

const COLORS: Partial<Record<string, string>> = { submitted: 'blue', returned: 'orange', accepted: 'cyan', in_progress: 'purple', completed: 'green' };

/** The status, unless it is clear from where this is, and what is unusual about the work order. */
export function StatusBadges({ workOrder: w, status = true }: { workOrder: WorkOrder; status?: boolean }) {
  const { t } = useTranslation('work-orders');
  const { known } = useTexts();
  return (
    <>
      {status && <Badge colorPalette={COLORS[w.status]}>{known('status', w.status)}</Badge>}
      {w.closedShort && <Badge colorPalette="orange">{t('closedShort')}</Badge>}
      {w.overdue && <Badge colorPalette="red">{t('overdue')}</Badge>}
      {w.priority !== 'normal' && <Badge variant="outline" colorPalette={w.priority === 'high' ? 'red' : undefined}>{t('priorityIs', { priority: known('priority', w.priority) })}</Badge>}
      {w.fulfillment === 'outsourced' && <Badge variant="outline">{known('fulfillment', w.fulfillment)}</Badge>}
    </>
  );
}

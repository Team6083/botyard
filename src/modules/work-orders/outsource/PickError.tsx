import { Button } from '@chakra-ui/react';
import { useTranslation } from 'react-i18next';
import type { WorkOrder } from '../../../api/work-orders/client';
import { ErrorAlert } from '../../../components/ErrorAlert';
import { refusedWorkOrders } from './refused';
import { RefusedWorkOrders } from './RefusedWorkOrders';

interface Props {
  error: unknown;
  /** The ids as they were sent. */
  sent: string[] | undefined;
  /** Whether a field of the form shows the error of this name already. */
  isShown?: (field: string) => boolean;
  picked: WorkOrder[];
  onChange: (picked: WorkOrder[]) => void;
  onLoadLatest?: () => void;
  loadingLatest?: boolean;
}

/** Why picked work orders could not go into a job, with a way to go on without them. */
export function PickError({ error, sent, isShown, picked, onChange, ...latest }: Props) {
  const { t } = useTranslation('work-orders');
  const { ids, rest } = refusedWorkOrders(error, sent);
  const left = picked.filter((w) => !ids.includes(w.id));
  return (
    <ErrorAlert error={error} issues={rest.filter((i) => !isShown?.(i.field))} {...latest}>
      <RefusedWorkOrders ids={ids} workOrders={picked} />
      {left.length < picked.length && <Button size="xs" variant="outline" alignSelf="start" mt="2" onClick={() => onChange(left)}>{t('outsource.leaveOut')}</Button>}
    </ErrorAlert>
  );
}

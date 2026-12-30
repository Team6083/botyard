import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useWorkOrders } from '../../api/work-orders/client';
import { ErrorAlert } from '../../components/ErrorAlert';
import { SelectField } from '../../components/ui/select';
import { processesQuery } from './queries';

interface Props {
  workshop: string;
  value: string;
  onChange: (id: string) => void;
  /** The one chosen earlier; it stays a choice after it was retired. */
  current?: { id: string; name: string } | null;
  errorText?: string;
  helperText?: string;
  /** The choice of none; by default "not chosen". */
  placeholder?: string;
}

export function ProcessField({ workshop, value, onChange, current, errorText, helperText, placeholder }: Props) {
  const { t } = useTranslation('work-orders');
  const processes = useQuery(processesQuery(useWorkOrders(), workshop));
  const options = (processes.data ?? []).filter((p) => p.status === 'active').map((p) => ({ value: p.id, label: p.name }));
  if (current && !options.some((o) => o.value === current.id)) {
    options.push({ value: current.id, label: processes.data ? t('retiredProcess', { name: current.name }) : current.name });
  }
  return (
    <>
      <SelectField label={t('process')} value={value} onChange={onChange} placeholder={placeholder ?? t('noProcess')} options={options} errorText={errorText} helperText={helperText} />
      {processes.isError && <ErrorAlert error={processes.error} onRetry={() => void processes.refetch()} />}
    </>
  );
}

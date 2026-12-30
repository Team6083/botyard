import { useQuery } from '@tanstack/react-query';
import type { ComboboxMember } from '@team6083/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useWorkOrders } from '../../api/work-orders/client';
import { PersonPicker } from '../projects/PersonPicker';
import { peopleSearch } from './access';
import { workloadQuery } from './queries';

interface Props {
  /** Gets the id, or "" when nobody is chosen. */
  onChange: (id: string) => void;
  /** Who is chosen to start with. */
  initial?: ComboboxMember;
  errorText?: string;
}

/** Who makes the work, with how much they have to do already. */
export function AssigneeField({ onChange, initial, errorText }: Props) {
  const { t } = useTranslation('work-orders');
  const api = useWorkOrders();
  const [chosen, setChosen] = useState(initial?.id ?? '');
  // Only a help: without an answer the usual text stays.
  const { data } = useQuery(workloadQuery(api));
  const load = data?.items.find((i) => i.assignee.id === chosen);
  const inHand = load ? load.acceptedCount + load.inProgressCount : 0;
  return (
    <PersonPicker
      search={peopleSearch(api)}
      label={t('assignee')}
      helperText={chosen && data ? t('workload', { count: inHand, remaining: load?.remaining ?? 0, overdue: load?.overdueCount ?? 0 }) : t('assigneeHelp')}
      initial={initial}
      errorText={errorText}
      onChange={(id) => {
        setChosen(id);
        onChange(id);
      }}
    />
  );
}

import { Button, HStack, Stack, Text } from '@chakra-ui/react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { EmptyState } from '@team6083/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuClipboardList } from 'react-icons/lu';
import { useWorkOrders, type Fulfillment, type WorkOrder } from '../../../api/work-orders/client';
import { pageState } from '../../../components/PageStates';
import { SelectField } from '../../../components/ui/select';
import { FULFILLMENTS } from '../filters';
import { workOrderNo } from '../paths';
import { workOrdersQuery } from '../queries';
import { useTexts } from '../texts';
import { useCursorPages } from '../useCursorPages';
import { WorkOrderTable } from '../WorkOrderTable';

interface Props {
  workshop: string;
  /** Whole work orders, as they may be on other pages of the list. */
  picked: WorkOrder[];
  onChange: (picked: WorkOrder[]) => void;
  /** So many can be picked. */
  room: number;
}

/** Picks work orders that can go into an outsource job: accepted ones that are in none. */
export function WorkOrderPicker(props: Props) {
  const { t } = useTranslation('work-orders');
  const { known, list } = useTexts();
  const [fulfillment, setFulfillment] = useState<Fulfillment | ''>('');
  const { picked, onChange, room } = props;
  return (
    <Stack gap="3">
      <Text textStyle="sm" color="fg.muted">{t('outsource.pickHelp')}</Text>
      <SelectField
        label={t('fulfillment.label')}
        size="sm"
        w="48"
        value={fulfillment}
        placeholder={t('all')}
        onChange={setFulfillment}
        options={FULFILLMENTS.map((f) => ({ value: f, label: known('fulfillment', f) }))}
      />
      <HStack wrap="wrap">
        <Text textStyle="sm" aria-live="polite">
          {t('outsource.picked', { count: picked.length, max: room })}
          {picked.length > 0 && <Text as="span" color="fg.muted">{` ${list(picked.map(workOrderNo))}`}</Text>}
        </Text>
        {picked.length > 0 && <Button size="xs" variant="ghost" onClick={() => onChange([])}>{t('outsource.clear')}</Button>}
      </HStack>
      <Candidates key={fulfillment} {...props} fulfillment={fulfillment || undefined} />
    </Stack>
  );
}

function Candidates({ workshop, picked, onChange, room, fulfillment }: Props & { fulfillment?: Fulfillment }) {
  const { t } = useTranslation('work-orders');
  const { cursor, pagination } = useCursorPages();
  const page = useQuery({ ...workOrdersQuery(useWorkOrders(), { status: ['accepted'], outsourceJobId: 'none', fulfillment }, cursor), placeholderData: keepPreviousData });
  const wait = pageState(page);
  if (wait || !page.data) return wait;
  const ids = picked.map((w) => w.id);
  const byId = new Map([...picked, ...page.data.items].map((w) => [w.id, w]));
  return (
    <WorkOrderTable
      // A job holds work orders of one workshop.
      workOrders={page.data.items.filter((w) => w.workshop === workshop)}
      empty={<EmptyState icon={<LuClipboardList />} title={t('outsource.noCandidates')} />}
      selection={{
        selected: ids,
        canSelect: (w) => ids.includes(w.id) || ids.length < room,
        // Picking a whole page may be more than there is room for.
        onChange: (next) => onChange(next.flatMap((id) => byId.get(id) ?? []).slice(0, room)),
      }}
      pagination={pagination(page.data.nextCursor, page.isPlaceholderData)}
    />
  );
}

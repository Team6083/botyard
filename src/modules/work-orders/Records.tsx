import { Badge, HStack, Stack, Text } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { DataTable, EmptyState, TitleBar, type DataColumn } from '@team6083/ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { LuBan, LuListChecks } from 'react-icons/lu';
import { useWorkOrders, type WorkOrder, type WorkOrderRecord } from '../../api/work-orders/client';
import { personName } from '../../api/personName';
import { pageState } from '../../components/PageStates';
import { recordsQuery } from './queries';
import { canVoid } from './rules';
import { useTexts } from './texts';
import { useViewer } from './useWorkshops';

/** What was reported about production and inspection, voided reports included. */
export function Records({ workOrder, actions, onVoid }: { workOrder: WorkOrder; actions: ReactNode; onVoid: (record: WorkOrderRecord) => void }) {
  const { t } = useTranslation('work-orders');
  const { known, time } = useTexts();
  const viewer = useViewer()(workOrder);
  const records = useQuery(recordsQuery(useWorkOrders(), workOrder.id));
  const amounts = (r: WorkOrderRecord) =>
    r.kind === 'production'
      ? t('madeCount', { count: r.quantity ?? 0 })
      : (['passed', 'rework', 'scrapped'] as const).filter((k) => r[k]).map((k) => `${t(`counts.${k}`)} ${r[k]}`).join(' · ');
  const columns: DataColumn<WorkOrderRecord>[] = [
    {
      key: 'what',
      header: t('report'),
      priority: 'primary',
      cell: (r) => (
        <Stack gap="0">
          <HStack wrap="wrap">
            <Text textDecoration={r.voidedAt ? 'line-through' : undefined}>{`${known('kind', r.kind)} · ${amounts(r)}`}</Text>
            {r.voidedAt && <Badge>{t('voided')}</Badge>}
          </HStack>
          {r.note && <Text textStyle="sm" color="fg.muted" whiteSpace="pre-wrap" overflowWrap="anywhere">{r.note}</Text>}
          {r.voidedAt && <Text textStyle="sm" color="fg.muted" overflowWrap="anywhere">{t('voidedBy', { name: r.voidedBy ? personName(r.voidedBy) : '—', reason: r.voidReason ?? '' })}</Text>}
        </Stack>
      ),
    },
    { key: 'by', header: t('reportedBy'), width: '12rem', cell: (r) => personName(r.createdBy) },
    { key: 'at', header: t('reportedAt'), width: '13rem', cell: (r) => time(r.createdAt) },
  ];
  return (
    <Stack gap="3" as="section">
      <TitleBar title={t('records')} end={actions} />
      {pageState(records) ?? (
        <DataTable
          aria-label={t('records')}
          rows={records.data ?? []}
          columns={columns}
          getRowId={(r) => r.id}
          empty={<EmptyState icon={<LuListChecks />} title={t('noRecords')} />}
          rowActions={(r) => (canVoid(r, workOrder, viewer) ? [{ value: 'void', label: t('action.void'), icon: <LuBan />, danger: true, onSelect: () => onVoid(r) }] : [])}
        />
      )}
    </Stack>
  );
}

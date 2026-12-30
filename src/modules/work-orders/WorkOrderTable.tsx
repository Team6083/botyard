import { HStack, Stack, Text } from '@chakra-ui/react';
import { DataTable, type DataColumn, type DataPagination, type DataSort, type DataTableSelection, type RowAction } from '@team6083/ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import type { WorkOrder } from '../../api/work-orders/client';
import { personName } from '../../api/personName';
import { RouteAnchor } from '../../components/RouteLinks';
import { workOrderNo, workOrderPath } from './paths';
import { StatusBadges } from './StatusBadges';
import { useTexts } from './texts';

interface Props {
  workOrders: WorkOrder[];
  empty?: ReactNode;
  pagination?: DataPagination;
  sort?: DataSort;
  /** For picking work orders: a click on a row picks it, and links leave the page as it is. */
  selection?: DataTableSelection<WorkOrder>;
  rowActions?: (w: WorkOrder) => RowAction[];
}

export function WorkOrderTable({ workOrders, empty, pagination, sort, selection, rowActions }: Props) {
  const { t } = useTranslation('work-orders');
  const { day } = useTexts();
  const navigate = useNavigate();
  const columns: DataColumn<WorkOrder>[] = [
    {
      key: 'part',
      header: t('workOrder'),
      priority: 'primary',
      cell: (w) => (
        <Stack gap="0">
          <RouteAnchor to={workOrderPath(w)} target={selection && '_blank'}>{`${workOrderNo(w)} ${w.part.name}`}</RouteAnchor>
          {w.part.partNumber && <Text textStyle="xs" color="fg.muted">{w.part.partNumber}</Text>}
        </Stack>
      ),
    },
    { key: 'status', header: t('status.label'), cell: (w) => <HStack wrap="wrap" gap="1"><StatusBadges workOrder={w} /></HStack> },
    { key: 'passed', header: t('passedOf'), numeric: true, cell: (w) => `${w.counts.passed} / ${w.quantity}` },
    { key: 'due', header: t('dueDate'), sortDirections: ['asc'], cell: (w) => w.dueDate && day(w.dueDate) },
    { key: 'process', header: t('process'), priority: 'secondary', cell: (w) => w.process?.name },
    { key: 'assignee', header: t('assignee'), priority: 'secondary', cell: (w) => w.assignee && personName(w.assignee) },
  ];
  return (
    <DataTable
      aria-label={t('workOrders')}
      rows={workOrders}
      columns={columns}
      getRowId={(w) => w.id}
      emptyCell="—"
      empty={empty}
      sort={sort}
      pagination={pagination}
      selection={selection}
      rowActions={rowActions}
      onRowClick={(w, e) => {
        if (selection) {
          const { selected, onChange, canSelect } = selection;
          if (selected.includes(w.id)) onChange(selected.filter((id) => id !== w.id));
          else if (canSelect?.(w) ?? true) onChange([...selected, w.id]);
          return;
        }
        if (!e.metaKey && !e.ctrlKey) void navigate(workOrderPath(w));
      }}
    />
  );
}

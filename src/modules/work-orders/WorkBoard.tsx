import { Button, HStack, Stack, Text } from '@chakra-ui/react';
import { DataTable, SelectionBar, type DataColumn, type DataPagination, type RowAction } from '@team6083/ui';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { LuPencil, LuUndo2 } from 'react-icons/lu';
import { useNavigate } from 'react-router';
import type { WorkOrder } from '../../api/work-orders/client';
import { personName } from '../../api/personName';
import { RouteAnchor } from '../../components/RouteLinks';
import { BatchDialog } from './BatchDialog';
import { FileLocation } from './FileLocation';
import { workOrderNo, workOrderPath } from './paths';
import { actionsFor, canPlan, listSteps, primaryAction } from './rules';
import { StatusBadges } from './StatusBadges';
import { useTexts } from './texts';
import { useViewer } from './useWorkshops';
import { useWorkOrderDialogs } from './useWorkOrderDialogs';

type Column = 'status' | 'quantity' | 'left' | 'awaiting' | 'due' | 'making' | 'assignee';

interface Props {
  workOrders: WorkOrder[];
  columns: Column[];
  /** Shows the note and the drawing with the part, for judging the work. */
  details?: boolean;
  /** Arranging is what the list is for, so it has a button in each row. */
  arranging?: boolean;
  empty?: ReactNode;
  pagination?: DataPagination;
  groupBy?: (w: WorkOrder) => string;
  groupLabel?: (key: string, workOrders: WorkOrder[]) => ReactNode;
}

/** Work orders to work through: the next step of each is in its row, and several can be accepted or arranged together. */
export function WorkBoard({ workOrders, columns, details, arranging, empty, pagination, groupBy, groupLabel }: Props) {
  const { t } = useTranslation('work-orders');
  const { day } = useTexts();
  const navigate = useNavigate();
  const viewer = useViewer();
  const { show, onStep, pending, dialogs } = useWorkOrderDialogs(workOrders);
  const [selected, setSelected] = useState<string[]>([]);
  // Accepting or arranging; kept while the dialog fades out.
  const [batch, setBatch] = useState({ open: false, accept: true, count: 0 });

  const steps = (w: WorkOrder) => listSteps(w, viewer(w));
  const acceptable = (w: WorkOrder) => actionsFor(w, viewer(w)).includes('accept');
  const plannable = (w: WorkOrder) => canPlan(w, viewer(w));
  const picked = workOrders.filter((w) => selected.includes(w.id));
  const toAccept = picked.filter(acceptable);
  const toPlan = picked.filter(plannable);
  const muted = (text: string) => <Text color="fg.muted">{text}</Text>;

  const all: Record<Column, DataColumn<WorkOrder>> = {
    status: { key: 'status', header: t('status.label'), cell: (w) => <HStack wrap="wrap" gap="1"><StatusBadges workOrder={w} /></HStack> },
    quantity: { key: 'quantity', header: t('quantity'), numeric: true, cell: (w) => w.quantity },
    left: {
      key: 'left',
      header: t('counts.remaining'),
      numeric: true,
      cell: (w) => (
        <Stack gap="0">
          <Text>{`${w.counts.remaining} / ${w.quantity}`}</Text>
          {w.counts.awaitingInspection > 0 && <Text textStyle="xs" color="fg.muted">{t('inspectHelp', { count: w.counts.awaitingInspection })}</Text>}
        </Stack>
      ),
    },
    awaiting: { key: 'awaiting', header: t('counts.awaitingInspection'), numeric: true, cell: (w) => w.counts.awaitingInspection },
    due: { key: 'due', header: t('dueDate'), cell: (w) => w.dueDate && day(w.dueDate) },
    making: {
      key: 'making',
      header: t('process'),
      cell: (w) => (
        <Stack gap="0">
          {w.process ? <Text>{w.process.name}</Text> : <Text color={w.status === 'accepted' ? 'fg.warning' : 'fg.muted'}>{t('noProcess')}</Text>}
          {[w.stockSpec, w.machine].filter(Boolean).map((text, i) => <Text key={i} textStyle="xs" color="fg.muted">{text}</Text>)}
        </Stack>
      ),
    },
    assignee: { key: 'assignee', header: t('assignee'), cell: (w) => (w.assignee ? personName(w.assignee) : muted(t('people.unassigned'))) },
  };
  const table: DataColumn<WorkOrder>[] = [
    {
      key: 'part',
      header: t('workOrder'),
      priority: 'primary',
      cell: (w) => (
        <Stack gap="1" align="flex-start">
          <RouteAnchor to={workOrderPath(w)}>{`${workOrderNo(w)} ${w.part.name}`}</RouteAnchor>
          <PartLine workOrder={w} />
          {!columns.includes('status') && <HStack wrap="wrap" gap="1"><StatusBadges workOrder={w} status={false} /></HStack>}
          {details && w.status === 'returned' && w.statusReason && <Text textStyle="sm" color="fg.warning" overflowWrap="anywhere">{t('reasonIs', { reason: w.statusReason })}</Text>}
          {details && w.note && <Text textStyle="sm" lineClamp={2} whiteSpace="pre-wrap" overflowWrap="anywhere">{w.note}</Text>}
          {details && w.part.fileLocation && <FileLocation value={w.part.fileLocation} />}
        </Stack>
      ),
    },
    ...columns.map((c) => all[c]),
  ];
  if (workOrders.some((w) => steps(w).length > 0 || (arranging && plannable(w)))) {
    table.push({
      key: 'next',
      header: t('nextStep'),
      cell: (w) => {
        if (arranging && plannable(w)) return <Button size="xs" variant="outline" onClick={() => show(w, { kind: 'edit' })}>{t('batch.plan')}</Button>;
        const next = steps(w);
        const primary = primaryAction(w, actionsFor(w, viewer(w)));
        return next.length > 0 && (
          <HStack wrap="wrap" gap="1">
            {next.map((s) => <Button key={s} size="xs" variant={s === primary ? 'solid' : 'outline'} loading={pending === w.id} onClick={() => onStep(w, s)}>{t(`action.${s}`)}</Button>)}
          </HStack>
        );
      },
    });
  }
  const rowActions = (w: WorkOrder): RowAction[] => [
    ...(plannable(w) && !arranging ? [{ value: 'plan', label: t('batch.plan'), icon: <LuPencil />, onSelect: () => show(w, { kind: 'edit' }) }] : []),
    ...(actionsFor(w, viewer(w)).includes('return') ? [{ value: 'return', label: t('action.return'), icon: <LuUndo2 />, onSelect: () => show(w, { kind: 'reason', step: 'return' }) }] : []),
  ];
  const selectable = workOrders.some((w) => acceptable(w) || plannable(w));
  return (
    <>
      <DataTable
        aria-label={t('workOrders')}
        rows={workOrders}
        columns={table}
        getRowId={(w) => w.id}
        emptyCell="—"
        empty={empty}
        pagination={pagination}
        groupBy={groupBy}
        groupLabel={groupLabel}
        selection={selectable ? { selected, onChange: setSelected, canSelect: (w) => acceptable(w) || plannable(w) } : undefined}
        rowActions={workOrders.some((w) => rowActions(w).length > 0) ? rowActions : undefined}
        onRowClick={(w, e) => {
          if (!e.metaKey && !e.ctrlKey) void navigate(workOrderPath(w));
        }}
      />
      <SelectionBar count={picked.length} onClear={() => setSelected([])}>
        {toPlan.length > 0 && <Button size="sm" variant={toAccept.length > 0 ? 'outline' : 'solid'} onClick={() => setBatch({ open: true, accept: false, count: toPlan.length })}>{t('batch.planCount', { count: toPlan.length })}</Button>}
        {toAccept.length > 0 && <Button size="sm" onClick={() => setBatch({ open: true, accept: true, count: toAccept.length })}>{t('batch.acceptCount', { count: toAccept.length })}</Button>}
      </SelectionBar>
      <BatchDialog
        open={batch.open}
        onClose={() => setBatch((b) => ({ ...b, open: false }))}
        workOrders={batch.accept ? toAccept : toPlan}
        accept={batch.accept}
        count={batch.count}
        onDone={() => setSelected([])}
      />
      {dialogs}
    </>
  );
}

/** What tells the part apart: number, revision and material. */
function PartLine({ workOrder: { part } }: { workOrder: WorkOrder }) {
  const { t } = useTranslation('work-orders');
  const text = [part.partNumber, part.revision && t('revisionNo', { revision: part.revision }), part.material].filter(Boolean).join(' · ');
  return text ? <Text textStyle="xs" color="fg.muted">{text}</Text> : null;
}

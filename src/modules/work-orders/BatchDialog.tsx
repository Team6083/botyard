import { List, SimpleGrid, Text } from '@chakra-ui/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError, toaster } from '@team6083/ui';
import { fieldIssues, isVersionConflict } from '../../api/errors';
import type { BatchSet, Priority, WorkOrder } from '../../api/work-orders/client';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import { SelectField } from '../../components/ui/select';
import { useErrorText } from '../../components/useErrorText';
import { AssigneeField } from './AssigneeField';
import { PRIORITIES } from './filters';
import { workOrderNo } from './paths';
import { ProcessField } from './ProcessField';
import { useBatch } from './queries';
import { StockField, type Stock } from './StockField';
import { useTexts } from './texts';
import { UsedField } from './UsedField';

interface Props {
  open: boolean;
  onClose: () => void;
  workOrders: WorkOrder[];
  /** How many there were when it opened; saved ones leave `workOrders`. */
  count: number;
  /** Accepting them, or only arranging accepted ones. */
  accept: boolean;
  onDone: () => void;
}

/** Gives several work orders the same process, stock, machine, person or priority. What is left empty stays as it is on each. */
export function BatchDialog({ open, onClose, count, ...rest }: Props) {
  const { t } = useTranslation('work-orders');
  return (
    <AppDialog open={open} onClose={onClose} size="lg" title={t(rest.accept ? 'batch.acceptTitle' : 'batch.planTitle', { count })}>
      <BatchForm {...rest} onClose={onClose} />
    </AppDialog>
  );
}

function BatchForm({ workOrders, accept, onDone, onClose }: Omit<Props, 'open' | 'count'>) {
  const { t } = useTranslation('work-orders');
  const { known } = useTexts();
  const batch = useBatch();
  const [assigneeId, setAssignee] = useState('');
  const [priority, setPriority] = useState<Priority | ''>('');
  const [processId, setProcess] = useState('');
  const [stock, setStock] = useState<Stock>({ stockPartId: '', stockSpec: '' });
  const [machine, setMachine] = useState('');
  const [tooLong, setTooLong] = useState(false);
  const set: BatchSet = {
    ...(assigneeId && { assigneeId }),
    ...(priority && { priority }),
    ...(processId && { processId }),
    ...(stock.stockPartId ? { stockPartId: stock.stockPartId } : stock.stockSpec.trim() && { stockSpec: stock.stockSpec.trim() }),
    ...(machine.trim() && { machine: machine.trim() }),
  };
  const long = { stock: stock.stockSpec.trim().length > 200, machine: machine.trim().length > 100 };
  const [workshop] = useState(workOrders[0]?.workshop ?? '');
  const submit = () => {
    if (long.stock || long.machine) return setTooLong(true);
    if (!accept && Object.keys(set).length === 0) return onClose();
    batch.mutate({ workOrders, set, accept }, {
      onSuccess: ({ items }) => {
        toaster.success({ title: t(accept ? 'batch.accepted' : 'batch.planned', { count: items.length }) });
        onDone();
        onClose();
      },
    });
  };
  const longText = (is: boolean) => (tooLong && is ? t('common:fieldCodes.too_long') : undefined);
  return (
    <DialogForm submitLabel={t(accept ? 'action.accept' : 'common:actions.save')} pending={batch.isPending} locked={workOrders.length === 0} onSubmit={submit}>
      <Text color="fg.muted">{t('batch.help')}</Text>
      <SimpleGrid columns={{ base: 1, md: 2 }} gap="4">
        <AssigneeField onChange={setAssignee} />
        <SelectField label={t('priority.label')} value={priority} placeholder={t('batch.keep')} onChange={setPriority} options={PRIORITIES.map((p) => ({ value: p, label: known('priority', p) }))} />
        <ProcessField workshop={workshop} value={processId} onChange={setProcess} placeholder={t('batch.keep')} />
        <UsedField kind="machine" value={machine} onChange={setMachine} placeholder={t('batch.keep')} errorText={longText(long.machine)} />
        <StockField workshop={workshop} value={stock} onChange={setStock} placeholder={t('batch.keep')} errorText={longText(long.stock)} />
      </SimpleGrid>
      {batch.error && <BatchError error={batch.error} workOrders={batch.variables.workOrders} />}
    </DialogForm>
  );
}

/** Why nothing was saved: the work orders in the way, each with its reason, or the values that were refused. */
function BatchError({ error, workOrders }: { error: Error; workOrders: WorkOrder[] }) {
  const { t } = useTranslation('work-orders');
  const errorText = useErrorText();
  const items = error instanceof ApiError && Array.isArray(error.details.items) ? (error.details.items as { id?: string; code?: string }[]) : [];
  const inTheWay = items.flatMap(({ id, code = '' }) => {
    const w = workOrders.find((one) => one.id === id);
    return w ? [{ w, text: code === 'version_conflict' ? t('common:changedMeanwhile') : errorText(new ApiError(409, code, '', {})) }] : [];
  });
  const refused = fieldIssues(error).map(({ field, code }) => {
    const name = LABELS[field.replace('set.', '')];
    return { field: name ? t(name) : field, code };
  });
  return (
    <ErrorAlert error={error} issues={refused}>
      <Text>{t(isVersionConflict(error) ? 'batch.nothingSavedAgain' : 'batch.nothingSaved')}</Text>
      {inTheWay.length > 0 && (
        <List.Root ps="4">
          {inTheWay.map(({ w, text }) => <List.Item key={w.id}>{`${workOrderNo(w)} ${w.part.name}: ${text}`}</List.Item>)}
        </List.Root>
      )}
    </ErrorAlert>
  );
}

const LABELS: Record<string, string> = { assigneeId: 'assignee', priority: 'priority.label', processId: 'process', stockPartId: 'stockSpec', stockSpec: 'stockSpec', machine: 'machine' };

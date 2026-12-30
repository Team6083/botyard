import { Input, SimpleGrid, Text, Textarea } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { toaster } from '@team6083/ui';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import type { RecordCreate, WorkOrder } from '../../api/work-orders/client';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import { FormField } from '../../components/ui/field';
import { optionalText, useFieldError, useServerFieldErrors, wholeNumber } from '../../components/ui/form';
import { workOrderNo } from './paths';
import { useAddRecord } from './queries';

interface Props {
  open: boolean;
  onClose: () => void;
  workOrder: WorkOrder;
  kind: 'production' | 'inspection';
}

export function RecordDialog({ open, onClose, workOrder, kind }: Props) {
  const { t } = useTranslation('work-orders');
  const Form = kind === 'production' ? ProductionForm : InspectionForm;
  return (
    <AppDialog open={open} onClose={onClose} title={t(kind === 'production' ? 'produceTitle' : 'inspectTitle', { no: workOrderNo(workOrder) })}>
      <Form workOrder={workOrder} onClose={onClose} />
    </AppDialog>
  );
}

type FormProps = Pick<Props, 'workOrder' | 'onClose'>;

function useReport(workOrder: WorkOrder, onClose: () => void) {
  const { t } = useTranslation('work-orders');
  const add = useAddRecord(workOrder.id);
  const send = (record: RecordCreate) =>
    add.mutate(record, {
      onSuccess: (saved) => {
        // The server completes the work once enough parts have passed.
        const completed = saved.workOrder.status === 'completed';
        toaster.success({ title: t(completed ? 'done.completed' : 'done.record', { no: workOrderNo(workOrder) }) });
        onClose();
      },
    });
  return { add, send };
}

const productionSchema = z.object({ quantity: wholeNumber(1, 9999), note: optionalText(2000) });

function ProductionForm({ workOrder, onClose }: FormProps) {
  const { t } = useTranslation('work-orders');
  const { add, send } = useReport(workOrder, onClose);
  const { remaining } = workOrder.counts;
  const form = useForm({ resolver: zodResolver(productionSchema), defaultValues: { quantity: remaining > 0 ? String(remaining) : '', note: '' } });
  const fieldError = useFieldError();
  const rest = useServerFieldErrors(form, add.error);
  const { errors } = form.formState;
  return (
    <DialogForm submitLabel={t('action.produce')} pending={add.isPending} onSubmit={form.handleSubmit((v) => send({ kind: 'production', quantity: Number(v.quantity), note: v.note }))}>
      <FormField label={t('producedNow')} required helperText={t('producedHelp', { count: remaining })} errorText={fieldError(errors.quantity)}>
        <Input inputMode="numeric" autoComplete="off" {...form.register('quantity')} />
      </FormField>
      <FormField label={t('note')} errorText={fieldError(errors.note)}><Textarea autoresize rows={2} {...form.register('note')} /></FormField>
      <ErrorAlert error={add.error} issues={rest} />
    </DialogForm>
  );
}

const count = wholeNumber(0, 9999);
const inspectionSchema = z
  .object({ passed: count, rework: count, scrapped: count, note: optionalText(2000) })
  .refine((v) => Number(v.passed) + Number(v.rework) + Number(v.scrapped) > 0, { path: ['passed'], message: 'work-orders:inspectNothing' });

function InspectionForm({ workOrder, onClose }: FormProps) {
  const { t } = useTranslation('work-orders');
  const { add, send } = useReport(workOrder, onClose);
  // Kept up to date while the dialog is open: someone else may report too.
  const { awaitingInspection } = workOrder.counts;
  const form = useForm({ resolver: zodResolver(inspectionSchema), defaultValues: { passed: String(awaitingInspection), rework: '0', scrapped: '0', note: '' } });
  const fieldError = useFieldError();
  const rest = useServerFieldErrors(form, add.error);
  const { errors } = form.formState;
  const submit = form.handleSubmit(({ note, ...v }) => {
    const [passed, rework, scrapped] = [Number(v.passed), Number(v.rework), Number(v.scrapped)];
    if (passed + rework + scrapped > awaitingInspection) return form.setError('passed', { message: 'work-orders:errors.exceeds_awaiting' });
    send({ kind: 'inspection', passed, rework, scrapped, note });
  });
  return (
    <DialogForm submitLabel={t('action.inspect')} pending={add.isPending} onSubmit={submit}>
      <Text>{t('inspectHelp', { count: awaitingInspection })}</Text>
      <SimpleGrid columns={{ base: 1, sm: 3 }} gap="4">
        {(['passed', 'rework', 'scrapped'] as const).map((name) => (
          <FormField key={name} label={t(`counts.${name}`)} helperText={t(`inspectResultHelp.${name}`)} required errorText={fieldError(errors[name])}>
            <Input inputMode="numeric" autoComplete="off" {...form.register(name)} />
          </FormField>
        ))}
      </SimpleGrid>
      <FormField label={t('note')} errorText={fieldError(errors.note)}><Textarea autoresize rows={2} {...form.register('note')} /></FormField>
      <ErrorAlert error={add.error} issues={rest} />
    </DialogForm>
  );
}

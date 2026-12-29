import { Text, Textarea } from '@chakra-ui/react';
import { toaster } from '@team6083/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isVersionConflict } from '../../api/errors';
import { useBase } from '../../api/useBase';
import type { WorkOrder, WorkOrderRecord } from '../../api/work-orders/client';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import { FormField } from '../../components/ui/field';
import { workOrderNo } from './paths';
import { useLoadWorkOrder, useReasonStep, useVoidRecord, type ReasonStep } from './queries';
import { cancelNeedsReason } from './rules';

interface Props {
  open: boolean;
  onClose: () => void;
  workOrder: WorkOrder;
  /** A step of the work order, or voiding one of its records. */
  step: ReasonStep | { void: WorkOrderRecord };
}

/** A step that asks why. */
export function ReasonDialog({ open, onClose, workOrder, step }: Props) {
  const { t } = useTranslation('work-orders');
  const name = typeof step === 'string' ? step : 'void';
  return (
    <AppDialog size="sm" open={open} onClose={onClose} title={t(`ask.${name}.title`, { no: workOrderNo(workOrder) })}>
      <ReasonForm workOrder={workOrder} step={step} onClose={onClose} />
    </AppDialog>
  );
}

function ReasonForm({ workOrder, step, onClose }: Omit<Props, 'open'>) {
  const { t } = useTranslation('work-orders');
  const name = typeof step === 'string' ? step : 'void';
  const act = useReasonStep();
  const voiding = useVoidRecord();
  const save = typeof step === 'string' ? act : voiding;
  const [reason, setReason] = useState('');
  const [missing, setMissing] = useState(false);
  const { base, loading, loadLatest } = useBase({ current: workOrder, load: useLoadWorkOrder(workOrder.id), onLoaded: () => save.reset() });
  const required = step !== 'cancel' || cancelNeedsReason(base);
  const submit = () => {
    const text = reason.trim();
    if (required && !text) return setMissing(true);
    const onSuccess = () => {
      toaster.success({ title: t(`done.${name}`) });
      onClose();
    };
    if (typeof step === 'string') act.mutate({ base, step, reason: text }, { onSuccess });
    else voiding.mutate({ base, record: step.void, reason: text }, { onSuccess });
  };
  return (
    <DialogForm submitLabel={t(`action.${name}`)} danger={name === 'cancel' || name === 'void'} pending={save.isPending} locked={isVersionConflict(save.error)} onSubmit={submit}>
      <Text>{t(`ask.${name}.body`)}</Text>
      <FormField label={t('reason')} required={required} errorText={missing && !reason.trim() ? t('common:fieldCodes.required') : undefined}>
        <Textarea autoresize rows={2} maxLength={2000} value={reason} onChange={(e) => setReason(e.currentTarget.value)} />
      </FormField>
      <ErrorAlert error={save.error} onLoadLatest={loadLatest} loadingLatest={loading} />
    </DialogForm>
  );
}

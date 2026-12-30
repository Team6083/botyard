import { Text, Textarea } from '@chakra-ui/react';
import { toaster } from '@team6083/ui';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { isVersionConflict } from '../../api/errors';
import { useBase } from '../../api/useBase';
import type { WorkOrder, WorkOrderRecord } from '../../api/work-orders/client';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import { FormField } from '../../components/ui/field';
import { outsourceJobNo, workOrderNo } from './paths';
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
      <WorkOrderReason workOrder={workOrder} step={step} onClose={onClose} />
    </AppDialog>
  );
}

function WorkOrderReason({ workOrder, step, onClose }: Omit<Props, 'open'>) {
  const { t } = useTranslation('work-orders');
  const name = typeof step === 'string' ? step : 'void';
  const act = useReasonStep();
  const voiding = useVoidRecord();
  // Work nobody has started leaves its job when it is returned or cancelled.
  const leaves = (w: WorkOrder) => w.status === 'accepted' && w.outsourceJob && (step === 'return' || step === 'cancel');
  return (
    <ReasonForm
      current={workOrder}
      load={useLoadWorkOrder(workOrder.id)}
      save={typeof step === 'string' ? act : voiding}
      send={(base, reason, onSuccess) =>
        typeof step === 'string' ? act.mutate({ base, step, reason }, { onSuccess }) : voiding.mutate({ base, record: step.void, reason }, { onSuccess })
      }
      required={(base) => step !== 'cancel' || cancelNeedsReason(base)}
      body={(base) => (
        <>
          <Text>{t(`ask.${name}.body`)}</Text>
          {leaves(base) && base.outsourceJob && <Text>{t('outsource.leavesJob', { job: outsourceJobNo(base.outsourceJob) })}</Text>}
        </>
      )}
      submitLabel={t(`action.${name}`)}
      danger={name === 'cancel' || name === 'void'}
      doneText={t(`done.${name}`)}
      onClose={onClose}
    />
  );
}

interface FormProps<T> {
  current: T;
  load: () => Promise<T | undefined>;
  save: { error: Error | null; isPending: boolean; reset: () => void };
  send: (base: T, reason: string, onSuccess: () => void) => void;
  required: (base: T) => boolean;
  body: (base: T) => ReactNode;
  submitLabel: string;
  danger?: boolean;
  doneText: string;
  onClose: () => void;
}

/** What will happen and why, for anything with a version. */
export function ReasonForm<T>({ current, load, save, send, required, body, submitLabel, danger, doneText, onClose }: FormProps<T>) {
  const { t } = useTranslation('work-orders');
  const [reason, setReason] = useState('');
  const [missing, setMissing] = useState(false);
  const { base, loading, loadLatest } = useBase({ current, load, onLoaded: () => save.reset() });
  const submit = () => {
    const text = reason.trim();
    if (required(base) && !text) return setMissing(true);
    send(base, text, () => {
      toaster.success({ title: doneText });
      onClose();
    });
  };
  return (
    <DialogForm submitLabel={submitLabel} danger={danger} pending={save.isPending} locked={isVersionConflict(save.error)} onSubmit={submit}>
      {body(base)}
      <FormField label={t('reason')} required={required(base)} errorText={missing && !reason.trim() ? t('common:fieldCodes.required') : undefined}>
        <Textarea autoresize rows={2} maxLength={2000} value={reason} onChange={(e) => setReason(e.currentTarget.value)} />
      </FormField>
      <ErrorAlert error={save.error} onLoadLatest={loadLatest} loadingLatest={loading} />
    </DialogForm>
  );
}

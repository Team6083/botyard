import { toaster } from '@team6083/ui';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { isVersionConflict } from '../../api/errors';
import type { WorkOrder, WorkOrderRecord } from '../../api/work-orders/client';
import { useErrorText } from '../../components/useErrorText';
import { useStep, type ReasonStep } from './queries';
import { ReasonDialog } from './ReasonDialog';
import { RecordDialog } from './RecordDialog';
import type { Step } from './rules';
import { WorkOrderDialog } from './WorkOrderDialog';

export type WorkOrderDialogKind = { kind: 'edit' | 'accept' | 'production' | 'inspection' } | { kind: 'reason'; step: ReasonStep | { void: WorkOrderRecord } };

/** What can be done to a work order, from its own page and from lists. `current` are the ones on screen, for their latest state. */
export function useWorkOrderDialogs(current: readonly WorkOrder[]) {
  const { t } = useTranslation('work-orders');
  const errorText = useErrorText();
  const step = useStep();
  // The last dialog stays while it fades out, also when its work order leaves the list.
  const [dialog, setDialog] = useState<WorkOrderDialogKind & { workOrder: WorkOrder }>();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const show = (workOrder: WorkOrder, next: WorkOrderDialogKind) => {
    setDialog({ ...next, workOrder });
    setOpen(true);
  };
  const onStep = (w: WorkOrder, name: Step) => {
    switch (name) {
      case 'accept':
        return show(w, { kind: 'accept' });
      case 'produce':
        return show(w, { kind: 'production' });
      case 'inspect':
        return show(w, { kind: 'inspection' });
      default:
        return step.mutate({ base: w, step: name }, {
          onSuccess: () => toaster.success({ title: t(`done.${name}`) }),
          onError: (error) => toaster.error({ title: isVersionConflict(error) ? t('common:changedMeanwhile') : errorText(error) }),
        });
    }
  };
  let dialogs: ReactNode = null;
  if (dialog) {
    const w = current.find((c) => c.id === dialog.workOrder.id) ?? dialog.workOrder;
    if (dialog.kind === 'edit' || dialog.kind === 'accept') dialogs = <WorkOrderDialog open={open} onClose={close} workOrder={w} mode={dialog.kind} />;
    else if (dialog.kind === 'reason') dialogs = <ReasonDialog open={open} onClose={close} workOrder={w} step={dialog.step} />;
    else dialogs = <RecordDialog open={open} onClose={close} workOrder={w} kind={dialog.kind} />;
  }
  return { show, onStep, pending: step.isPending ? step.variables.base.id : undefined, dialogs };
}

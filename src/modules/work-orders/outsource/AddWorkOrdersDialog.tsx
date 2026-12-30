import { toaster } from '@team6083/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isVersionConflict } from '../../../api/errors';
import { useBase } from '../../../api/useBase';
import type { OutsourceJob, WorkOrder } from '../../../api/work-orders/client';
import { AppDialog, DialogForm } from '../../../components/ui/dialog';
import { outsourceJobNo } from '../paths';
import { PickError } from './PickError';
import { useChangeWorkOrders, useLoadOutsourceJob } from './queries';
import { MAX_WORK_ORDERS } from './rules';
import { WorkOrderPicker } from './WorkOrderPicker';

interface Props {
  open: boolean;
  onClose: () => void;
  job: OutsourceJob;
}

export function AddWorkOrdersDialog({ open, onClose, job }: Props) {
  const { t } = useTranslation('work-orders');
  return (
    <AppDialog open={open} onClose={onClose} size="xl" title={t('outsource.addTitle', { no: outsourceJobNo(job) })}>
      <AddForm job={job} onClose={onClose} />
    </AppDialog>
  );
}

function AddForm({ job, onClose }: Omit<Props, 'open'>) {
  const { t } = useTranslation('work-orders');
  const save = useChangeWorkOrders();
  const [picked, setPicked] = useState<WorkOrder[]>([]);
  const { base, loading, loadLatest } = useBase({
    current: job,
    load: useLoadOutsourceJob(job.id),
    onLoaded: (latest) => {
      // Someone else may have added some of them, or used up the room.
      setPicked((old) => old.filter((w) => !latest.workOrders.some((m) => m.id === w.id)).slice(0, MAX_WORK_ORDERS - latest.workOrders.length));
      save.reset();
    },
  });
  const submit = () => {
    if (picked.length === 0) return onClose();
    save.mutate({ base, add: picked.map((w) => w.id) }, {
      onSuccess: () => {
        toaster.success({ title: t('common:saved') });
        onClose();
      },
    });
  };
  return (
    <DialogForm submitLabel={t('outsource.add')} pending={save.isPending} locked={isVersionConflict(save.error)} onSubmit={submit}>
      <WorkOrderPicker workshop={base.workshop} picked={picked} onChange={setPicked} room={MAX_WORK_ORDERS - base.workOrders.length} />
      <PickError
        error={save.error}
        sent={save.variables?.add}
        picked={picked}
        onChange={(left) => {
          setPicked(left);
          save.reset();
        }}
        onLoadLatest={loadLatest}
        loadingLatest={loading}
      />
    </DialogForm>
  );
}

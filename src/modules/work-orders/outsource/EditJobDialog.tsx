import { zodResolver } from '@hookform/resolvers/zod';
import { toaster } from '@team6083/ui';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { hasCode, isVersionConflict } from '../../../api/errors';
import { nameProfile } from '../../../api/personName';
import { useBase } from '../../../api/useBase';
import type { OutsourceJob } from '../../../api/work-orders/client';
import { ErrorAlert } from '../../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../../components/ui/dialog';
import { useServerFieldErrors } from '../../../components/ui/form';
import { outsourceJobNo } from '../paths';
import { useViewer } from '../useWorkshops';
import { jobPatch, jobSchema, jobValuesOf } from './form';
import { JobFields } from './JobFields';
import { useLoadOutsourceJob, useUpdateOutsourceJob } from './queries';
import { editableJobFields } from './rules';

interface Props {
  open: boolean;
  onClose: () => void;
  job: OutsourceJob;
}

export function EditJobDialog({ open, onClose, job }: Props) {
  const { t } = useTranslation('work-orders');
  return (
    <AppDialog open={open} onClose={onClose} size="lg" title={t('editTitle', { no: outsourceJobNo(job) })}>
      <EditForm job={job} onClose={onClose} />
    </AppDialog>
  );
}

function EditForm({ job, onClose }: Omit<Props, 'open'>) {
  const { t } = useTranslation('work-orders');
  const viewer = useViewer();
  const save = useUpdateOutsourceJob();
  const form = useForm({ resolver: zodResolver(jobSchema), defaultValues: jobValuesOf(job) });
  const { base, loading, loadLatest } = useBase({
    current: job,
    load: useLoadOutsourceJob(job.id),
    onLoaded: (latest) => {
      form.reset(jobValuesOf(latest));
      save.reset();
    },
  });
  const fields = editableJobFields(base, viewer(base));
  const rest = useServerFieldErrors(form, save.error);
  const submit = form.handleSubmit((values) => {
    const patch = jobPatch(base, values, fields);
    if (Object.keys(patch).length === 0) return onClose();
    save.mutate({ base, patch }, {
      onSuccess: () => {
        toaster.success({ title: t('common:saved') });
        onClose();
      },
    });
  });
  return (
    <DialogForm submitLabel={t('common:actions.save')} pending={save.isPending} locked={isVersionConflict(save.error)} onSubmit={submit}>
      <JobFields key={base.version} form={form} fields={fields} assignee={base.assignee ? { ...nameProfile(base.assignee), id: base.assignee.id } : undefined} />
      <ErrorAlert
        error={save.error}
        issues={rest}
        onLoadLatest={loadLatest}
        loadingLatest={loading}
        // The stage moved on, so other fields may be changed now.
        onRetry={hasCode(save.error, 'invalid_transition') ? loadLatest : undefined}
      />
    </DialogForm>
  );
}

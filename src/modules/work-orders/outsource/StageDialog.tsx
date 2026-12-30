import { Alert, Input, Text } from '@chakra-ui/react';
import { toaster } from '@team6083/ui';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { hasCode, isVersionConflict } from '../../../api/errors';
import { personName } from '../../../api/personName';
import { useBase } from '../../../api/useBase';
import type { OutsourceJob } from '../../../api/work-orders/client';
import { ErrorAlert } from '../../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../../components/ui/dialog';
import { FormField } from '../../../components/ui/field';
import { useFieldError, useServerFieldErrors } from '../../../components/ui/form';
import { outsourceJobNo } from '../paths';
import { useTexts } from '../texts';
import { useViewer } from '../useWorkshops';
import { useLoadOutsourceJob, useSetStage } from './queries';
import { refusedWorkOrders } from './refused';
import { RefusedWorkOrders } from './RefusedWorkOrders';
import { moveKind, stagesFor, type SettableStage } from './rules';

interface Props {
  open: boolean;
  onClose: () => void;
  job: OutsourceJob;
  to: SettableStage;
}

/** Moves a job to another stage, after saying what that does to its work orders. */
export function StageDialog({ open, onClose, job, to }: Props) {
  const { t } = useTranslation('work-orders');
  const { known } = useTexts();
  return (
    <AppDialog size="sm" open={open} onClose={onClose} title={t('outsource.stageTitle', { no: outsourceJobNo(job), stage: known('stage', to) })}>
      <StageForm job={job} to={to} onClose={onClose} />
    </AppDialog>
  );
}

function StageForm({ job, to, onClose }: Omit<Props, 'open'>) {
  const { t } = useTranslation('work-orders');
  const { known } = useTexts();
  const viewer = useViewer();
  const fieldError = useFieldError();
  const save = useSetStage();
  const form = useForm({ defaultValues: { expectedAt: job.expectedAt ?? '' } });
  const { base, loading, loadLatest } = useBase({
    current: job,
    load: useLoadOutsourceJob(job.id),
    onLoaded: (latest) => {
      form.reset({ expectedAt: latest.expectedAt ?? '' });
      save.reset();
    },
  });
  const rest = useServerFieldErrors(form, save.error);
  // Someone else may have moved it before the latest was loaded.
  const possible = stagesFor(base, viewer(base)).includes(to);
  const kind = moveKind(base.stage, to);
  const submitLabel = { confirm: t('outsource.confirm'), revert: t('outsource.revert'), forward: t('outsource.setStage'), back: t('outsource.setStage') }[kind];
  const submit = form.handleSubmit(({ expectedAt }) =>
    save.mutate({ base, stage: to, ...(expectedAt === (base.expectedAt ?? '') ? {} : { expectedAt: expectedAt || null }) }, {
      onSuccess: (saved) => {
        toaster.success({ title: `${outsourceJobNo(saved)} · ${known('stage', saved.stage)}` });
        onClose();
      },
    }),
  );
  return (
    <DialogForm submitLabel={submitLabel} danger={kind === 'revert'} pending={save.isPending} locked={!possible || isVersionConflict(save.error)} onSubmit={submit}>
      {possible ? (
        <>
          {effectsOf(base, kind).map(({ key, ...values }) => <Text key={key}>{t(`outsource.effect.${key}`, values)}</Text>)}
          <FormField label={t('outsource.expectedAt')} helperText={t('outsource.expectedAtHelp')} errorText={fieldError(form.formState.errors.expectedAt)}>
            <Input type="date" {...form.register('expectedAt')} />
          </FormField>
        </>
      ) : (
        <Alert.Root status="warning">
          <Alert.Indicator />
          <Alert.Description>{t('outsource.movedOn', { stage: known('stage', base.stage) })}</Alert.Description>
        </Alert.Root>
      )}
      <ErrorAlert error={save.error} issues={rest} onLoadLatest={loadLatest} loadingLatest={loading} onRetry={hasCode(save.error, 'invalid_transition') ? loadLatest : undefined}>
        <RefusedWorkOrders ids={refusedWorkOrders(save.error).ids} workOrders={base.workOrders} />
      </ErrorAlert>
    </DialogForm>
  );
}

interface Effect {
  key: 'starts' | 'assigns' | 'fixes' | 'takesBack' | 'drops' | 'clears';
  count?: number;
  name?: string;
}

/** What a move does besides changing the stage. */
function effectsOf({ workOrders, assignee }: OutsourceJob, kind: ReturnType<typeof moveKind>): Effect[] {
  switch (kind) {
    case 'confirm': {
      const unassigned = workOrders.filter((w) => !w.assignee).length;
      return [
        { key: 'starts', count: workOrders.length },
        ...(assignee && unassigned > 0 ? [{ key: 'assigns' as const, count: unassigned, name: personName(assignee) }] : []),
        { key: 'fixes' },
      ];
    }
    case 'revert': {
      const cancelled = workOrders.filter((w) => w.status === 'cancelled').length;
      return [{ key: 'takesBack', count: workOrders.length - cancelled }, ...(cancelled > 0 ? [{ key: 'drops' as const, count: cancelled }] : []), { key: 'clears' }];
    }
    case 'back':
      return [{ key: 'clears' }];
    case 'forward':
      return [];
  }
}

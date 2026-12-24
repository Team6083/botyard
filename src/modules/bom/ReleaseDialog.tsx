import { Input, Text, Textarea } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { toaster } from '@team6083/ui';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { hasCode, isVersionConflict } from '../../api/errors';
import { body, ifMatch, type BomDraft, type BomProblem } from '../../api/part-numbers/client';
import { useBase } from '../../api/useBase';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import { FormField } from '../../components/ui/field';
import { optionalText, useFieldError, useServerFieldErrors } from '../../components/ui/form';
import { useProject } from '../projects/useProject';
import { releasePath } from './paths';
import { ProblemList } from './ProblemList';
import { useBomMutation, useBomQueries } from './queries';

const schema = z.object({ label: optionalText(100), note: optionalText(2000) });

interface Props {
  open: boolean;
  onClose: () => void;
  /** The draft the user is looking at; exactly this version is released. */
  draft: BomDraft;
}

export function ReleaseDialog({ open, onClose, draft }: Props) {
  const { t } = useTranslation('bom');
  return (
    <AppDialog open={open} onClose={onClose} title={t('releaseTitle')}>
      <ReleaseForm draft={draft} onClose={onClose} />
    </AppDialog>
  );
}

function ReleaseForm({ draft, onClose }: Omit<Props, 'open'>) {
  const { t } = useTranslation('bom');
  const project = useProject();
  const navigate = useNavigate();
  const query = useQuery(useBomQueries().draft);
  // Success reloads the draft: releasing raises its version.
  const release = useBomMutation((api, path, { base, values }: { base: BomDraft; values: z.infer<typeof schema> }) =>
    body(api.POST('/projects/{org}/{proj}/bom/releases', { params: { path, header: ifMatch(base.version) }, body: values })),
  );
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { label: '', note: '' } });
  // What the user typed is about the release, not the draft, so loading the latest draft keeps it.
  const { base, loading, loadLatest } = useBase({
    current: draft,
    load: async () => (await query.refetch({ throwOnError: true })).data,
    onLoaded: () => release.reset(),
  });
  const fieldError = useFieldError();
  const rest = useServerFieldErrors(form, release.error);
  const { errors } = form.formState;
  const blocked = hasCode(release.error, 'release_blocked') && Array.isArray(release.error.details.problems) ? (release.error.details.problems as BomProblem[]) : [];
  return (
    <DialogForm
      submitLabel={t('release')}
      pending={release.isPending}
      locked={isVersionConflict(release.error)}
      onSubmit={form.handleSubmit((values) =>
        release.mutate({ base, values }, {
          onSuccess: (r) => {
            toaster.success({ title: t('released', { no: r.releaseNo }) });
            onClose();
            void navigate(releasePath(project, r.releaseNo));
          },
        }),
      )}
    >
      <Text>{t('releaseHelp', { count: base.lineCount })}</Text>
      <FormField label={t('label')} helperText={t('labelHelp')} errorText={fieldError(errors.label)}><Input autoComplete="off" {...form.register('label')} /></FormField>
      <FormField label={t('note')} errorText={fieldError(errors.note)}><Textarea autoresize rows={2} {...form.register('note')} /></FormField>
      <ErrorAlert error={release.error} issues={rest} onLoadLatest={loadLatest} loadingLatest={loading}>
        {blocked.length > 0 && <ProblemList problems={blocked} />}
      </ErrorAlert>
    </DialogForm>
  );
}

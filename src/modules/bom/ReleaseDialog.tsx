import { Input, Text, Textarea } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { toaster } from '@team6083/ui';
import { Controller, useForm } from 'react-hook-form';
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
import { SelectField } from '../../components/ui/select';
import { useProject } from '../projects/useProject';
import { releasePath } from './paths';
import { ProblemList } from './ProblemList';
import { useBomMutation, useBomQueries } from './queries';

const KINDS = ['major', 'minor'] as const;
const schema = z.object({ kind: z.enum(KINDS), label: optionalText(100), note: optionalText(2000) });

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
  // Newest first, so the first one says which numbers come next. A change of the draft reloads it too.
  const releases = useQuery({ ...useBomQueries().releases(undefined), staleTime: 0 });
  const newest = releases.data?.items[0];
  const next = newest && { major: `${newest.major + 1}`, minor: `${newest.major}.${newest.minor + 1}` };
  // Success reloads the draft: releasing raises its version.
  const release = useBomMutation((api, path, { base, values }: { base: BomDraft; values: z.infer<typeof schema> }) =>
    body(api.POST('/projects/{org}/{proj}/bom/releases', { params: { path, header: ifMatch(base.version) }, body: values })),
  );
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { kind: 'major' as (typeof KINDS)[number], label: '', note: '' } });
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
      // A release is final, so not before the user could choose its number.
      locked={releases.isPending || isVersionConflict(release.error)}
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
      {/* The first release is always a major one. */}
      {(newest || releases.isError) && (
        <Controller
          control={form.control}
          name="kind"
          render={({ field }) => (
            <SelectField
              label={t('version')}
              value={field.value}
              onChange={field.onChange}
              helperText={t(`releaseKindHelp.${field.value}`)}
              errorText={fieldError(errors.kind)}
              options={KINDS.map((k) => ({ value: k, label: next ? t(`releaseKindNext.${k}`, { no: next[k] }) : t(`releaseKind.${k}`) }))}
            />
          )}
        />
      )}
      <FormField label={t('label')} helperText={t('labelHelp')} errorText={fieldError(errors.label)}><Input autoComplete="off" {...form.register('label')} /></FormField>
      <FormField label={t('note')} errorText={fieldError(errors.note)}><Textarea autoresize rows={2} {...form.register('note')} /></FormField>
      <ErrorAlert error={release.error} issues={rest} onLoadLatest={loadLatest} loadingLatest={loading}>
        {blocked.length > 0 && <ProblemList problems={blocked} />}
      </ErrorAlert>
    </DialogForm>
  );
}

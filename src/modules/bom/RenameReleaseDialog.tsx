import { Input } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { toaster } from '@team6083/ui';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { isVersionConflict } from '../../api/errors';
import { body, ifMatch, type BomRelease } from '../../api/part-numbers/client';
import { useBase } from '../../api/useBase';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import { FormField } from '../../components/ui/field';
import { optionalText, useFieldError, useServerFieldErrors } from '../../components/ui/form';
import { useBomMutation, useBomQueries } from './queries';

const schema = z.object({ label: optionalText(100) });

interface Props {
  open: boolean;
  onClose: () => void;
  release: BomRelease;
}

/** Changes the label, the only thing of a release that can change. */
export function RenameReleaseDialog({ open, onClose, release }: Props) {
  const { t } = useTranslation('bom');
  return (
    <AppDialog open={open} onClose={onClose} title={t('renameReleaseTitle', { no: release.releaseNo })}>
      <RenameForm release={release} onClose={onClose} />
    </AppDialog>
  );
}

function RenameForm({ release, onClose }: Omit<Props, 'open'>) {
  const { t } = useTranslation('bom');
  const query = useQuery(useBomQueries().release(release.releaseNo));
  const save = useBomMutation((api, path, { base, label }: { base: BomRelease; label: string }) =>
    body(api.PATCH('/projects/{org}/{proj}/bom/releases/{releaseNo}', { params: { path: { ...path, releaseNo: base.releaseNo }, header: ifMatch(base.version) }, body: { label } })),
  );
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { label: release.label } });
  const { base, loading, loadLatest } = useBase({
    current: release,
    load: async () => (await query.refetch({ throwOnError: true })).data,
    onLoaded: (latest) => {
      form.reset({ label: latest.label });
      save.reset();
    },
  });
  const fieldError = useFieldError();
  const rest = useServerFieldErrors(form, save.error);
  return (
    <DialogForm
      submitLabel={t('common:actions.save')}
      pending={save.isPending}
      locked={isVersionConflict(save.error)}
      onSubmit={form.handleSubmit(({ label }) =>
        save.mutate({ base, label }, {
          onSuccess: () => {
            toaster.success({ title: t('common:saved') });
            onClose();
          },
        }),
      )}
    >
      <FormField label={t('label')} helperText={t('labelHelp')} errorText={fieldError(form.formState.errors.label)}><Input autoComplete="off" {...form.register('label')} /></FormField>
      <ErrorAlert error={save.error} issues={rest} onLoadLatest={loadLatest} loadingLatest={loading} />
    </DialogForm>
  );
}

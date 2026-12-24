import { Alert, Input, Skeleton } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { toaster } from '@team6083/ui';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { isVersionConflict } from '../../api/errors';
import { body, ifMatch, usePartNumbers, type Project } from '../../api/part-numbers/client';
import { useBase } from '../../api/useBase';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import { FormField } from '../../components/ui/field';
import { useFieldError, useServerFieldErrors } from '../../components/ui/form';
import { itemsQuery } from '../parts/queries';
import { projectQuery } from './queries';
import { useAdminMutation } from './useMe';

const schema = z.object({
  prefix: z.string().trim().min(1, 'common:fieldCodes.required').regex(/^(?=.{2,40}$)[A-Za-z0-9]+(-[A-Za-z0-9]+)*$|^$/, 'projects:prefixInvalid'),
  confirmPrefix: z.string().trim().min(1, 'common:fieldCodes.required'),
});

/** Changes the prefix, and so every part number of the project: the user sees how many and types the current one. */
export function PrefixDialog({ open, onClose, project }: { open: boolean; onClose: () => void; project: Project }) {
  const { t } = useTranslation('projects');
  return (
    <AppDialog open={open} onClose={onClose} title={t('changePrefixTitle', { name: project.name })}>
      <PrefixForm project={project} onClose={onClose} />
    </AppDialog>
  );
}

function PrefixForm({ project, onClose }: { project: Project; onClose: () => void }) {
  const { t } = useTranslation('projects');
  const api = usePartNumbers();
  const query = useQuery(projectQuery(api, project.orgKey, project.key));
  const items = useQuery(itemsQuery(api, project));
  const change = useAdminMutation((client, { base, values }: { base: Project; values: z.infer<typeof schema> }) =>
    body(client.POST('/projects/{org}/{proj}/prefix', { params: { path: { org: base.orgKey, proj: base.key }, header: ifMatch(base.version) }, body: values })),
  );
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { prefix: '', confirmPrefix: '' } });
  const { base, loading, loadLatest } = useBase({
    current: project,
    load: async () => (await query.refetch({ throwOnError: true })).data,
    onLoaded: () => {
      // What was confirmed may no longer be the current prefix.
      form.resetField('confirmPrefix');
      change.reset();
    },
  });
  const fieldError = useFieldError();
  const rest = useServerFieldErrors(form, change.error);
  const { errors } = form.formState;
  return (
    <DialogForm
      danger
      submitLabel={t('changePrefix')}
      pending={change.isPending}
      // Not before the user could see how many items it changes.
      locked={!items.data || isVersionConflict(change.error)}
      onSubmit={form.handleSubmit((values) => {
        if (values.prefix === base.prefix) return form.setError('prefix', { message: 'projects:prefixSame' });
        if (values.confirmPrefix !== base.prefix) return form.setError('confirmPrefix', { message: 'projects:confirmMismatch' });
        change.mutate({ base, values }, {
          onSuccess: (r) => {
            toaster.success({ title: t('prefixChanged', { count: r.affectedItems }) });
            onClose();
          },
        });
      })}
    >
      {items.data ? (
        <Alert.Root status="warning">
          <Alert.Indicator />
          <Alert.Description>{t('prefixWarning', { count: items.data.length })} {t('prefixKept')}</Alert.Description>
        </Alert.Root>
      ) : items.isError ? (
        <ErrorAlert error={items.error} onRetry={() => void items.refetch()} />
      ) : (
        <Skeleton h="16" />
      )}
      <FormField label={t('newPrefix')} required helperText={t('prefixHelp')} errorText={fieldError(errors.prefix)}>
        <Input autoComplete="off" spellCheck={false} {...form.register('prefix')} />
      </FormField>
      <FormField label={t('confirmPrefix', { prefix: base.prefix })} required errorText={fieldError(errors.confirmPrefix)}>
        <Input autoComplete="off" spellCheck={false} {...form.register('confirmPrefix')} />
      </FormField>
      <ErrorAlert error={change.error} issues={rest} onLoadLatest={loadLatest} loadingLatest={loading} />
    </DialogForm>
  );
}

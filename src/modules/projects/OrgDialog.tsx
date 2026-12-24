import { Input } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { toaster } from '@team6083/ui';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { isVersionConflict } from '../../api/errors';
import { body, ifMatch, usePartNumbers, type Org } from '../../api/part-numbers/client';
import { useBase } from '../../api/useBase';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import { FormField } from '../../components/ui/field';
import { requiredText, useFieldError, useServerFieldErrors } from '../../components/ui/form';
import { keyText } from './keyText';
import { orgPath } from './paths';
import { orgQuery } from './queries';
import { useAdminMutation } from './useMe';

interface Props {
  open: boolean;
  onClose: () => void;
}

/** Creates an organization. */
export function OrgDialog({ open, onClose }: Props) {
  const { t } = useTranslation('projects');
  return (
    <AppDialog open={open} onClose={onClose} title={t('newOrg')}>
      <NewOrgForm onClose={onClose} />
    </AppDialog>
  );
}

const newOrg = z.object({ name: requiredText(100), key: keyText });

function NewOrgForm({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('projects');
  const navigate = useNavigate();
  const create = useAdminMutation((api, v: z.infer<typeof newOrg>) => body(api.POST('/orgs', { body: v })));
  const form = useForm({ resolver: zodResolver(newOrg), defaultValues: { name: '', key: '' } });
  const fieldError = useFieldError();
  const rest = useServerFieldErrors(form, create.error);
  const { errors } = form.formState;
  return (
    <DialogForm
      submitLabel={t('common:actions.add')}
      pending={create.isPending}
      onSubmit={form.handleSubmit((v) =>
        create.mutate(v, {
          onSuccess: (org) => {
            toaster.success({ title: t('common:added') });
            onClose();
            void navigate(orgPath(org.key));
          },
        }),
      )}
    >
      <FormField label={t('name')} required errorText={fieldError(errors.name)}><Input autoComplete="off" {...form.register('name')} /></FormField>
      <FormField label={t('key')} required helperText={t('keyHelp')} errorText={fieldError(errors.key)}><Input autoComplete="off" spellCheck={false} {...form.register('key')} /></FormField>
      <ErrorAlert error={create.error} issues={rest} />
    </DialogForm>
  );
}

export function RenameOrgDialog({ open, onClose, org }: Props & { org: Org }) {
  const { t } = useTranslation('projects');
  return (
    <AppDialog open={open} onClose={onClose} title={t('renameOrgTitle', { name: org.name })}>
      <RenameOrgForm org={org} onClose={onClose} />
    </AppDialog>
  );
}

const rename = z.object({ name: requiredText(100) });

function RenameOrgForm({ org, onClose }: { org: Org; onClose: () => void }) {
  const { t } = useTranslation('projects');
  const query = useQuery(orgQuery(usePartNumbers(), org.key));
  const save = useAdminMutation((api, { base, name }: { base: Org; name: string }) =>
    body(api.PATCH('/orgs/{org}', { params: { path: { org: base.key }, header: ifMatch(base.version) }, body: { name } })),
  );
  const form = useForm({ resolver: zodResolver(rename), defaultValues: { name: org.name } });
  const { base, loading, loadLatest } = useBase({
    current: org,
    load: async () => (await query.refetch({ throwOnError: true })).data,
    onLoaded: (latest) => {
      form.reset({ name: latest.name });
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
      onSubmit={form.handleSubmit(({ name }) =>
        save.mutate({ base, name }, {
          onSuccess: () => {
            toaster.success({ title: t('common:saved') });
            onClose();
          },
        }),
      )}
    >
      <FormField label={t('name')} required errorText={fieldError(form.formState.errors.name)}><Input autoComplete="off" {...form.register('name')} /></FormField>
      <ErrorAlert error={save.error} issues={rest} onLoadLatest={loadLatest} loadingLatest={loading} />
    </DialogForm>
  );
}

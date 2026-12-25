import { Input } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { toaster } from '@team6083/ui';
import { Controller, useForm, useWatch, type Control } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { hasCode, isVersionConflict } from '../../api/errors';
import { body, ifMatch, usePartNumbers, type Org, type Project } from '../../api/part-numbers/client';
import { useBase } from '../../api/useBase';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import { FormField } from '../../components/ui/field';
import { requiredText, useFieldError, useServerFieldErrors } from '../../components/ui/form';
import { SelectField } from '../../components/ui/select';
import { defaultPrefix, keyText } from './keyText';
import { projectPath } from './paths';
import { projectQuery } from './queries';
import { useAdminMutation } from './useMe';

interface Props {
  open: boolean;
  onClose: () => void;
}

const VISIBILITIES = ['private', 'internal', 'public'] as const;
const editSchema = z.object({ name: requiredText(100), visibility: z.enum(VISIBILITIES) });
const createSchema = editSchema.extend({ key: keyText });
type EditValues = z.infer<typeof editSchema>;

/** Who can see the project without being given access. */
function VisibilityField<T extends EditValues>({ control }: { control: Control<T> }) {
  const { t } = useTranslation('projects');
  // Both forms have the field; the generic only spares a second copy.
  const own = control as unknown as Control<EditValues>;
  return (
    <Controller
      control={own}
      name="visibility"
      render={({ field, fieldState }) => (
        <SelectField
          label={t('visibility.label')}
          value={field.value}
          onChange={field.onChange}
          helperText={t(`visibilityHelp.${field.value}`)}
          // The form only offers valid values, so a refusal is about public projects.
          errorText={fieldState.error && t('publicRefused')}
          options={VISIBILITIES.map((v) => ({ value: v, label: t(`visibility.${v}`) }))}
        />
      )}
    />
  );
}

export function NewProjectDialog({ open, onClose, org }: Props & { org: Org }) {
  const { t } = useTranslation('projects');
  return (
    <AppDialog open={open} onClose={onClose} title={t('newProject')}>
      <NewProjectForm org={org} onClose={onClose} />
    </AppDialog>
  );
}

function NewProjectForm({ org, onClose }: { org: Org; onClose: () => void }) {
  const { t } = useTranslation('projects');
  const navigate = useNavigate();
  // xxyy is the only numbering scheme there is.
  const create = useAdminMutation((api, v: z.infer<typeof createSchema>) => body(api.POST('/orgs/{org}/projects', { params: { path: { org: org.key } }, body: { ...v, scheme: 'xxyy' } })));
  const form = useForm({ resolver: zodResolver(createSchema), defaultValues: { name: '', key: '', visibility: 'private' as Project['visibility'] } });
  const key = useWatch({ control: form.control, name: 'key' });
  const fieldError = useFieldError();
  const rest = useServerFieldErrors(form, create.error);
  const { errors } = form.formState;
  // The prefix comes from the key, so the key is what to change.
  const prefixTaken = hasCode(create.error, 'prefix_taken');
  const taken = prefixTaken && create.variables?.key === key.trim() ? t('projectPrefixTaken', { prefix: defaultPrefix(org.prefix, key.trim()) }) : undefined;
  return (
    <DialogForm
      submitLabel={t('common:actions.add')}
      pending={create.isPending}
      onSubmit={form.handleSubmit((v) =>
        create.mutate(v, {
          onSuccess: (project) => {
            toaster.success({ title: t('common:added') });
            onClose();
            void navigate(projectPath(project));
          },
        }),
      )}
    >
      <FormField label={t('name')} required errorText={fieldError(errors.name)}><Input autoComplete="off" {...form.register('name')} /></FormField>
      <FormField label={t('key')} required helperText={t('projectKeyHelp', { prefix: defaultPrefix(org.prefix, key.trim() || '…') })} errorText={fieldError(errors.key) ?? taken}>
        <Input autoComplete="off" spellCheck={false} {...form.register('key')} />
      </FormField>
      <VisibilityField control={form.control} />
      <ErrorAlert error={prefixTaken ? null : create.error} issues={rest} />
    </DialogForm>
  );
}

export function EditProjectDialog({ open, onClose, project }: Props & { project: Project }) {
  const { t } = useTranslation('projects');
  return (
    <AppDialog open={open} onClose={onClose} title={t('editProject')}>
      <EditProjectForm project={project} onClose={onClose} />
    </AppDialog>
  );
}

const valuesOf = ({ name, visibility }: Project): EditValues => ({ name, visibility });

function EditProjectForm({ project, onClose }: { project: Project; onClose: () => void }) {
  const { t } = useTranslation('projects');
  const query = useQuery(projectQuery(usePartNumbers(), project.orgKey, project.key));
  const save = useAdminMutation((api, { base, values }: { base: Project; values: EditValues }) =>
    body(api.PATCH('/projects/{org}/{proj}', {
      params: { path: { org: base.orgKey, proj: base.key }, header: ifMatch(base.version) },
      // Only what changed: an unchanged "public" is refused once the server turns public projects off.
      body: { name: values.name, ...(values.visibility !== base.visibility ? { visibility: values.visibility } : {}) },
    })),
  );
  const form = useForm({ resolver: zodResolver(editSchema), defaultValues: valuesOf(project) });
  const { base, loading, loadLatest } = useBase({
    current: project,
    load: async () => (await query.refetch({ throwOnError: true })).data,
    onLoaded: (latest) => {
      form.reset(valuesOf(latest));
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
      onSubmit={form.handleSubmit((values) =>
        save.mutate({ base, values }, {
          onSuccess: () => {
            toaster.success({ title: t('common:saved') });
            onClose();
          },
        }),
      )}
    >
      <FormField label={t('name')} required errorText={fieldError(form.formState.errors.name)}><Input autoComplete="off" {...form.register('name')} /></FormField>
      <VisibilityField control={form.control} />
      <ErrorAlert error={save.error} issues={rest} onLoadLatest={loadLatest} loadingLatest={loading} />
    </DialogForm>
  );
}

import { Checkbox, CheckboxGroup, Fieldset, Input, Skeleton, Stack, Text } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { toaster } from '@team6083/ui';
import { useId } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { isVersionConflict } from '../../api/errors';
import { subjectName } from '../../api/personName';
import { useBase } from '../../api/useBase';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import { FormField } from '../../components/ui/field';
import { requiredText, useFieldError, useServerFieldErrors } from '../../components/ui/form';
import { SelectField } from '../../components/ui/select';
import { useAccessMutation, useRoleText, type AccessBinding, type AccessSource, type NewBinding } from './access';
import { PersonPicker } from './PersonPicker';

interface Props {
  open: boolean;
  onClose: () => void;
  access: AccessSource;
}

const SUBJECTS = ['user', 'group', 'realm_role', 'client_role'] as const;

const roleList = z.array(z.string()).min(1, 'projects:rolesRequired');
const editSchema = z.object({ roles: roleList });

const schema = z
  .object({ subjectType: z.enum(SUBJECTS), subject: requiredText(255), roles: roleList })
  .refine((v) => v.subjectType !== 'group' || v.subject.startsWith('/'), { path: ['subject'], message: 'projects:groupInvalid' })
  .refine((v) => v.subjectType !== 'client_role' || /^[^:]+:.+$/.test(v.subject), { path: ['subject'], message: 'projects:clientRoleInvalid' });

export function AddAccessDialog({ open, onClose, access }: Props) {
  const { t } = useTranslation('projects');
  return (
    <AppDialog open={open} onClose={onClose} title={t('addAccessTo', { name: access.name })}>
      <AddAccessForm access={access} onClose={onClose} />
    </AppDialog>
  );
}

/** The roles of a binding, any number of them but at least one. */
function RolesField({ access, value, onChange, errorText }: { access: AccessSource; value: string[]; onChange: (roles: string[]) => void; errorText?: string }) {
  const { t } = useTranslation('projects');
  const roles = useQuery(access.roles);
  const roleText = useRoleText(access.roleTexts);
  const id = useId();
  if (!roles.data) {
    return roles.isError ? <ErrorAlert error={roles.error} onRetry={() => void roles.refetch()} /> : <Skeleton h="24" />;
  }
  // A role the binding has but the list lacks stays in sight, so that saving never drops it unnoticed.
  const keys = [...new Set([...roles.data.map((r) => r.key), ...value])];
  return (
    <Fieldset.Root invalid={!!errorText}>
      <CheckboxGroup value={value} onValueChange={onChange} invalid={!!errorText}>
        <Fieldset.Legend textStyle="sm" fontWeight="medium" mb="2">{t('role')}</Fieldset.Legend>
        <Stack gap="3">
          {keys.map((key) => {
            const { name, help } = roleText(key, roles.data.find((r) => r.key === key));
            const helpId = help ? `${id}-${key}` : undefined;
            return (
              <Checkbox.Root key={key} value={key} alignItems="flex-start">
                <Checkbox.HiddenInput aria-describedby={helpId} />
                <Checkbox.Control />
                <Stack gap="0">
                  <Checkbox.Label>{name}</Checkbox.Label>
                  {help && <Text id={helpId} textStyle="xs" color="fg.muted">{help}</Text>}
                </Stack>
              </Checkbox.Root>
            );
          })}
        </Stack>
      </CheckboxGroup>
      {errorText && <Fieldset.ErrorText>{errorText}</Fieldset.ErrorText>}
    </Fieldset.Root>
  );
}

function AddAccessForm({ access, onClose }: Omit<Props, 'open'>) {
  const { t } = useTranslation('projects');
  const add = useAccessMutation(access, access.create);
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { subjectType: 'user', subject: '', roles: access.defaultRoles } as NewBinding });
  const roles = useQuery(access.roles);
  const type = useWatch({ control: form.control, name: 'subjectType' });
  const fieldError = useFieldError();
  const rest = useServerFieldErrors(form, add.error);
  const subjectError = fieldError(form.formState.errors.subject);
  return (
    <DialogForm
      submitLabel={t('common:actions.add')}
      pending={add.isPending}
      locked={!roles.data}
      onSubmit={form.handleSubmit((v) =>
        add.mutate(v, {
          onSuccess: () => {
            toaster.success({ title: t('common:added') });
            onClose();
          },
        }),
      )}
    >
      <Controller
        control={form.control}
        name="subjectType"
        render={({ field }) => (
          <SelectField
            label={t('subject.label')}
            value={field.value}
            onChange={(v) => {
              field.onChange(v);
              form.setValue('subject', '');
              form.clearErrors('subject');
              add.reset();
            }}
            options={SUBJECTS.map((s) => ({ value: s, label: t(`subject.${s}`) }))}
          />
        )}
      />
      {type === 'user' ? (
        <PersonPicker
          search={access.people}
          label={t('person')}
          required
          helperText={t('personHelp')}
          errorText={subjectError}
          onChange={(id) => form.setValue('subject', id, { shouldValidate: form.formState.isSubmitted })}
        />
      ) : (
        <FormField
          key={type}
          label={t(`subject.${type}`)}
          required
          helperText={t(type === 'group' ? 'groupHelp' : type === 'realm_role' ? 'realmRoleHelp' : 'clientRoleHelp')}
          errorText={subjectError}
        >
          <Input autoComplete="off" spellCheck={false} {...form.register('subject')} />
        </FormField>
      )}
      <Controller
        control={form.control}
        name="roles"
        render={({ field, fieldState }) => <RolesField access={access} value={field.value} onChange={field.onChange} errorText={fieldError(fieldState.error)} />}
      />
      <ErrorAlert error={add.error} issues={rest} />
    </DialogForm>
  );
}

interface EditProps extends Props {
  binding: AccessBinding;
  load: () => Promise<AccessBinding | undefined>;
}

export function EditAccessDialog({ open, onClose, ...props }: EditProps) {
  const { t } = useTranslation('projects');
  return (
    <AppDialog open={open} onClose={onClose} title={t('editAccess', { name: subjectName(props.binding) })}>
      <EditAccessForm {...props} onClose={onClose} />
    </AppDialog>
  );
}

function EditAccessForm({ access, binding, load, onClose }: Omit<EditProps, 'open'>) {
  const { t } = useTranslation('projects');
  const save = useAccessMutation(access, ({ base, roles }: { base: AccessBinding; roles: string[] }) => access.setRoles(base, roles));
  const form = useForm({ resolver: zodResolver(editSchema), defaultValues: { roles: binding.roles } });
  const roles = useQuery(access.roles);
  const fieldError = useFieldError();
  const rest = useServerFieldErrors(form, save.error);
  const { base, loading, loadLatest } = useBase({
    current: binding,
    load,
    onLoaded: (latest) => {
      form.reset({ roles: latest.roles });
      save.reset();
    },
    onGone: () => {
      toaster.info({ title: t('common:goneMeanwhile') });
      onClose();
    },
  });
  return (
    <DialogForm
      submitLabel={t('common:actions.save')}
      pending={save.isPending}
      locked={!roles.data || isVersionConflict(save.error)}
      onSubmit={form.handleSubmit((v) =>
        save.mutate({ base, roles: v.roles }, {
          onSuccess: () => {
            toaster.success({ title: t('common:saved') });
            onClose();
          },
        }),
      )}
    >
      <Controller
        control={form.control}
        name="roles"
        render={({ field, fieldState }) => <RolesField access={access} value={field.value} onChange={field.onChange} errorText={fieldError(fieldState.error)} />}
      />
      <ErrorAlert error={save.error} issues={rest} onLoadLatest={loadLatest} loadingLatest={loading} />
    </DialogForm>
  );
}

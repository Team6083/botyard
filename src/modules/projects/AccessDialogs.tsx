import { Input } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { MemberCombobox, toaster } from '@team6083/ui';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { isVersionConflict } from '../../api/errors';
import { body, usePartNumbers, type Binding, type Role } from '../../api/part-numbers/client';
import { nameProfile, subjectName } from '../../api/part-numbers/personName';
import { useBase } from '../../api/useBase';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import { FormField } from '../../components/ui/field';
import { requiredText, useFieldError, useServerFieldErrors } from '../../components/ui/form';
import { SelectField } from '../../components/ui/select';
import { bindingsApi, type BindingScope, type NewBinding } from './bindings';
import { useAdminMutation } from './useMe';

interface Props {
  open: boolean;
  onClose: () => void;
  scope: BindingScope;
}

const ROLES = ['viewer', 'editor', 'admin'] as const;
const SUBJECTS = ['user', 'group', 'realm_role', 'client_role'] as const;

const schema = z
  .object({ subjectType: z.enum(SUBJECTS), subject: requiredText(255), role: z.enum(ROLES) })
  .refine((v) => v.subjectType !== 'group' || v.subject.startsWith('/'), { path: ['subject'], message: 'projects:groupInvalid' })
  .refine((v) => v.subjectType !== 'client_role' || /^[^:]+:.+$/.test(v.subject), { path: ['subject'], message: 'projects:clientRoleInvalid' });

export function AddAccessDialog({ open, onClose, scope }: Props) {
  const { t } = useTranslation('projects');
  return (
    <AppDialog open={open} onClose={onClose} title={t('addAccessTo', { name: scope.name })}>
      <AddAccessForm scope={scope} onClose={onClose} />
    </AppDialog>
  );
}

function RoleField({ value, onChange }: { value: Role; onChange: (role: Role) => void }) {
  const { t } = useTranslation('projects');
  return (
    <SelectField
      label={t('role')}
      value={value}
      onChange={(v) => v && onChange(v)}
      helperText={t(`roleHelp.${value}`)}
      options={ROLES.map((r) => ({ value: r, label: t(`roles.${r}`) }))}
    />
  );
}

function AddAccessForm({ scope, onClose }: Omit<Props, 'open'>) {
  const { t } = useTranslation('projects');
  const add = useAdminMutation((api, v: NewBinding) => bindingsApi(api, scope).create(v));
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { subjectType: 'user', subject: '', role: 'viewer' } as NewBinding });
  const type = useWatch({ control: form.control, name: 'subjectType' });
  const fieldError = useFieldError();
  const rest = useServerFieldErrors(form, add.error);
  const subjectError = fieldError(form.formState.errors.subject);
  return (
    <DialogForm
      submitLabel={t('common:actions.add')}
      pending={add.isPending}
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
        <PersonField errorText={subjectError} onChange={(id) => form.setValue('subject', id, { shouldValidate: form.formState.isSubmitted })} />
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
      <Controller control={form.control} name="role" render={({ field }) => <RoleField value={field.value} onChange={field.onChange} />} />
      <ErrorAlert error={add.error} issues={rest} />
    </DialogForm>
  );
}

/** Finds someone among the people who have signed in before. The server searches; it returns at most 20. */
function PersonField({ onChange, errorText }: { onChange: (id: string) => void; errorText?: string }) {
  const { t } = useTranslation('projects');
  const api = usePartNumbers();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const users = useQuery({
    queryKey: ['part-numbers', 'users', query],
    queryFn: async ({ signal }) => (await body(api.GET('/users', { params: { query: { query: query || undefined, limit: 20 } }, signal }))).items.map((u) => ({ ...nameProfile(u), id: u.id, email: u.email })),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <FormField label={t('person')} required helperText={t('personHelp')} errorText={errorText}>
        <MemberCombobox
          members={users.data ?? []}
          placeholder={t('personPlaceholder')}
          onValueChange={(e) => onChange(e.value[0] ?? '')}
          onInputValueChange={(e) => {
            if (e.reason === 'input-change') setText(e.inputValue);
          }}
        />
      </FormField>
      {users.isError && <ErrorAlert error={users.error} onRetry={() => void users.refetch()} />}
    </>
  );
}

interface EditProps extends Props {
  binding: Binding;
  load: () => Promise<Binding | undefined>;
}

export function EditAccessDialog({ open, onClose, ...props }: EditProps) {
  const { t } = useTranslation('projects');
  return (
    <AppDialog open={open} onClose={onClose} title={t('editAccess', { name: subjectName(props.binding) })}>
      <EditAccessForm {...props} onClose={onClose} />
    </AppDialog>
  );
}

function EditAccessForm({ scope, binding, load, onClose }: Omit<EditProps, 'open'>) {
  const { t } = useTranslation('projects');
  const [role, setRole] = useState<Role>(binding.role);
  const save = useAdminMutation((api, base: Binding) => bindingsApi(api, scope).setRole(base, role));
  const { base, loading, loadLatest } = useBase({
    current: binding,
    load,
    onLoaded: (latest) => {
      setRole(latest.role);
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
      locked={isVersionConflict(save.error)}
      onSubmit={() =>
        save.mutate(base, {
          onSuccess: () => {
            toaster.success({ title: t('common:saved') });
            onClose();
          },
        })
      }
    >
      <RoleField value={role} onChange={setRole} />
      <ErrorAlert error={save.error} onLoadLatest={loadLatest} loadingLatest={loading} />
    </DialogForm>
  );
}

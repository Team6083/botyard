import { Input } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { toaster } from '@team6083/ui';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { isVersionConflict } from '../../api/errors';
import { body, ifMatch, type Material } from '../../api/part-numbers/client';
import { useBase } from '../../api/useBase';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import { FormField } from '../../components/ui/field';
import { requiredText, useFieldError, useServerFieldErrors } from '../../components/ui/form';
import { SelectField } from '../../components/ui/select';
import { useAdminMutation } from '../projects/useMe';

interface Props {
  open: boolean;
  onClose: () => void;
  /** The material to edit; none creates one. */
  material?: Material;
  load?: () => Promise<Material | undefined>;
}

const schema = z.object({
  name: requiredText(100),
  status: z.enum(['active', 'retired']),
  // May be negative: that is how to put one before the others, which start at 0.
  sortOrder: z.string().trim().min(1, 'common:fieldCodes.required').regex(/^(-?\d{1,6})?$/, 'common:fieldCodes.invalid'),
});
type Values = z.infer<typeof schema>;

const valuesOf = (m?: Material): Values => ({ name: m?.name ?? '', status: m?.status ?? 'active', sortOrder: String(m?.sortOrder ?? 0) });

export function MaterialDialog({ open, onClose, ...props }: Props) {
  const { t } = useTranslation('admin');
  return (
    <AppDialog open={open} onClose={onClose} title={props.material ? t('editMaterial', { name: props.material.name }) : t('newMaterial')}>
      <MaterialForm {...props} onClose={onClose} />
    </AppDialog>
  );
}

function MaterialForm({ onClose, material, load }: Omit<Props, 'open'>) {
  const { t } = useTranslation('admin');
  const save = useAdminMutation((api, { base, values: { name, status, ...v } }: { base?: Material; values: Values }) => {
    const sortOrder = Number(v.sortOrder);
    return base
      ? body(api.PATCH('/materials/{materialId}', { params: { path: { materialId: base.id }, header: ifMatch(base.version) }, body: { name, status, sortOrder } }))
      : body(api.POST('/materials', { body: { name, sortOrder } }));
  });
  const form = useForm({ resolver: zodResolver(schema), defaultValues: valuesOf(material) });
  const { base, loading, loadLatest } = useBase({
    current: material,
    load: async () => load?.(),
    onLoaded: (latest) => {
      form.reset(valuesOf(latest));
      save.reset();
    },
  });
  const fieldError = useFieldError();
  const rest = useServerFieldErrors(form, save.error);
  const { errors } = form.formState;
  return (
    <DialogForm
      submitLabel={t(material ? 'common:actions.save' : 'common:actions.add')}
      pending={save.isPending}
      locked={!!material && isVersionConflict(save.error)}
      onSubmit={form.handleSubmit((values) =>
        save.mutate({ base, values }, {
          onSuccess: () => {
            toaster.success({ title: t(material ? 'common:saved' : 'common:added') });
            onClose();
          },
        }),
      )}
    >
      <FormField label={t('name')} required errorText={fieldError(errors.name)}><Input autoComplete="off" {...form.register('name')} /></FormField>
      {material && (
        <Controller
          control={form.control}
          name="status"
          render={({ field }) => (
            <SelectField label={t('status.label')} value={field.value} onChange={field.onChange} options={(['active', 'retired'] as const).map((s) => ({ value: s, label: t(`status.${s}`) }))} />
          )}
        />
      )}
      <FormField label={t('sortOrder')} required helperText={t('sortOrderHelp')} errorText={fieldError(errors.sortOrder)}><Input maxW="32" autoComplete="off" {...form.register('sortOrder')} /></FormField>
      <ErrorAlert error={save.error} issues={rest} onLoadLatest={material ? loadLatest : undefined} loadingLatest={loading} />
    </DialogForm>
  );
}

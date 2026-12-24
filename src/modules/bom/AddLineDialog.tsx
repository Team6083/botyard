import { Input, Text, Textarea } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { toaster } from '@team6083/ui';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { body, type BomLine, type Item } from '../../api/part-numbers/client';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import { FormField } from '../../components/ui/field';
import { optionalText, useFieldError, useServerFieldErrors, wholeNumber } from '../../components/ui/form';
import { Picker } from '../../components/ui/picker';
import { SelectField } from '../../components/ui/select';
import { itemOption } from '../parts/itemForm';
import { subtreeIds } from '../parts/tree';
import { makerText } from './LineChild';
import { PartbookPicker } from './PartbookPicker';
import { useBomMutation, useBomQueries } from './queries';

interface Props {
  open: boolean;
  onClose: () => void;
  assembly: Item;
  items: readonly Item[];
  /** The lines the assembly has: it can use a thing only once. */
  lines: readonly BomLine[];
}

const schema = z.object({
  childKind: z.enum(['item', 'partbook', 'custom']),
  childId: z.string().min(1, 'common:fieldCodes.required'),
  quantity: wholeNumber(1, 9999),
  note: optionalText(500),
});

export function AddLineDialog({ open, onClose, ...props }: Props) {
  const { t } = useTranslation('bom');
  return (
    <AppDialog open={open} onClose={onClose} title={t('addLineTo', { name: props.assembly.name })}>
      <AddLineForm {...props} onClose={onClose} />
    </AppDialog>
  );
}

function AddLineForm({ onClose, assembly, items, lines }: Omit<Props, 'open'>) {
  const { t } = useTranslation('bom');
  const add = useBomMutation((api, path, v: z.infer<typeof schema>) =>
    body(api.POST('/projects/{org}/{proj}/bom/lines', { params: { path }, body: { ...v, quantity: Number(v.quantity), parentItemId: assembly.id } })),
  );
  const customParts = useQuery(useBomQueries().customParts);
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { childKind: 'item' as z.infer<typeof schema>['childKind'], childId: '', quantity: '1', note: '' } });
  const kind = useWatch({ control: form.control, name: 'childKind' });
  const fieldError = useFieldError();
  const rest = useServerFieldErrors(form, add.error);
  const { errors } = form.formState;

  const used = new Set(lines.map((l) => l.childId));
  const below = subtreeIds(items, assembly.id);
  const itemChoices = items
    .filter((i) => below.has(i.id) && i.id !== assembly.id && i.status === 'active' && i.type !== 'multibody' && !used.has(i.id))
    .map(itemOption);
  const customChoices = (customParts.data ?? [])
    .filter((p) => !p.linkedPartbookId && !used.has(p.id))
    .map((p) => ({ value: p.id, label: p.name, detail: makerText(p) }));

  const childError = fieldError(errors.childId);
  const setChild = (id: string) => form.setValue('childId', id, { shouldValidate: form.formState.isSubmitted });
  return (
    <DialogForm
      submitLabel={t('common:actions.add')}
      pending={add.isPending}
      onSubmit={form.handleSubmit((values) =>
        add.mutate(values, {
          onSuccess: () => {
            toaster.success({ title: t('common:added') });
            onClose();
          },
        }),
      )}
    >
      <Controller
        control={form.control}
        name="childKind"
        render={({ field }) => (
          <SelectField
            label={t('kind.label')}
            value={field.value}
            onChange={(v) => {
              field.onChange(v);
              form.setValue('childId', '');
              form.clearErrors('childId');
              add.reset();
            }}
            options={(['item', 'partbook', 'custom'] as const).map((v) => ({ value: v, label: t(`kind.${v}`) }))}
          />
        )}
      />
      {kind === 'item' && (
        <Picker label={t('item')} options={itemChoices} onChange={setChild} errorText={childError} helperText={t(itemChoices.length ? 'itemHelp' : 'noItemChoices')} />
      )}
      {kind === 'partbook' && <PartbookPicker onChange={setChild} errorText={childError} />}
      {kind === 'custom' && (
        <>
          <Picker label={t('customPart')} options={customChoices} onChange={setChild} errorText={childError} />
          {customChoices.length === 0 && !customParts.isError && customParts.data && <Text color="fg.muted">{t('noCustomChoices')}</Text>}
          {customParts.isError && <ErrorAlert error={customParts.error} onRetry={() => void customParts.refetch()} />}
        </>
      )}
      <LineFields form={{ quantity: form.register('quantity'), note: form.register('note') }} errors={{ quantity: fieldError(errors.quantity), note: fieldError(errors.note) }} />
      <ErrorAlert error={add.error} issues={rest} />
    </DialogForm>
  );
}

interface LineFieldsProps {
  form: Record<'quantity' | 'note', object>;
  errors: Record<'quantity' | 'note', string | undefined>;
}

/** The fields of a line that can change later. */
export function LineFields({ form, errors }: LineFieldsProps) {
  const { t } = useTranslation('bom');
  return (
    <>
      <FormField label={t('quantity')} required errorText={errors.quantity}>
        <Input inputMode="numeric" maxW="32" autoComplete="off" {...form.quantity} />
      </FormField>
      <FormField label={t('note')} errorText={errors.note}>
        <Textarea autoresize rows={2} {...form.note} />
      </FormField>
    </>
  );
}

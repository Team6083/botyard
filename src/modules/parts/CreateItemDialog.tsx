import { Button, Dialog, Stack, Text } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { toaster } from '@team6083/ui';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { fieldIssues } from '../../api/errors';
import type { Item } from '../../api/part-numbers/client';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogFooter } from '../../components/ui/dialog';
import { useFieldError, useServerFieldErrors } from '../../components/ui/form';
import { Picker } from '../../components/ui/picker';
import { SelectField } from '../../components/ui/select';
import { useProject } from '../projects/useProject';
import { ItemFields } from './ItemFields';
import { createBody, emptyValues, itemOption, itemSchema } from './itemForm';
import { itemPath } from './paths';
import { useCreateItem } from './queries';

interface Props {
  open: boolean;
  onClose: () => void;
  items: readonly Item[];
  /** The assembly to start with; the top-level one by default. */
  parent?: Item;
  /** Makes a part from this multibody part: the type, assembly and source are settled, and the page stays for the next one. */
  source?: Item;
}

export function CreateItemDialog({ open, onClose, ...props }: Props) {
  const { t } = useTranslation('parts');
  return (
    <AppDialog open={open} onClose={onClose} title={props.source ? t('addMadeTitle', { name: props.source.name }) : t('create')}>
      <CreateItemForm {...props} onClose={onClose} />
    </AppDialog>
  );
}

function CreateItemForm({ onClose, items, parent, source }: Omit<Props, 'open'>) {
  const { t } = useTranslation('parts');
  const project = useProject();
  const navigate = useNavigate();
  const create = useCreateItem();
  const assemblies = items.filter((i) => i.type === 'assembly' && i.status === 'active');
  const form = useForm({
    resolver: zodResolver(itemSchema),
    defaultValues: {
      ...emptyValues(source?.parentId ?? (parent ?? items.find((i) => i.parentId === null))?.id ?? ''),
      sourceId: source?.id ?? '',
    },
  });
  const fieldError = useFieldError();
  const unknown = useServerFieldErrors(form, create.error);
  // Fields that are settled are not shown, so neither would be their errors.
  const rest = source ? [...unknown, ...fieldIssues(create.error).filter((i) => ['type', 'parentId', 'sourceId'].includes(i.field))] : unknown;
  const settledParent = source && items.find((i) => i.id === source.parentId);
  const submit = form.handleSubmit((values) =>
    create.mutate(createBody(values), {
      onSuccess: (item) => {
        toaster.success({ title: t('created', { partNumber: item.partNumber }) });
        onClose();
        // Empty for the next one, even when it is opened again before this one has faded out.
        if (source) form.reset();
        else void navigate(itemPath(project, item));
      },
    }),
  );
  return (
    <form onSubmit={(e) => void submit(e)} noValidate>
      <Dialog.Body>
        <Stack gap="4">
          {source ? (
            settledParent && <Text color="fg.muted">{t('addMadeHelp', { parent: settledParent.name, source: source.partNumber })}</Text>
          ) : (
            <>
              <Controller
                control={form.control}
                name="type"
                render={({ field }) => (
                  <SelectField
                    label={t('type.label')}
                    required
                    name={field.name}
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    options={(['part', 'multibody', 'assembly'] as const).map((v) => ({ value: v, label: t(`type.${v}`) }))}
                  />
                )}
              />
              <Controller
                control={form.control}
                name="parentId"
                render={({ field }) => (
                  <Picker
                    label={t('parent')}
                    options={assemblies.map(itemOption)}
                    defaultValue={field.value}
                    onChange={(id) => {
                      field.onChange(id);
                      // A source sits under the same assembly as its parts.
                      form.setValue('sourceId', '');
                    }}
                    errorText={fieldError(form.formState.errors.parentId)}
                  />
                )}
              />
            </>
          )}
          <ItemFields form={form} items={items} hideSource={!!source} />
          <ErrorAlert error={create.error} issues={rest} />
        </Stack>
      </Dialog.Body>
      <DialogFooter>
        <Button size="sm" type="submit" loading={create.isPending}>{t('createSubmit')}</Button>
      </DialogFooter>
    </form>
  );
}

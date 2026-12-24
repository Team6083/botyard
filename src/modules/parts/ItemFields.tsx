import { Input, Textarea } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { Controller, useWatch, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { usePartNumbers, type Item } from '../../api/part-numbers/client';
import { ErrorAlert } from '../../components/ErrorAlert';
import { FormField } from '../../components/ui/field';
import { useFieldError } from '../../components/ui/form';
import { SelectField } from '../../components/ui/select';
import { hasMaterial, hasSourceAndRevision, itemOption, type ItemValues } from './itemForm';
import { activeMaterialsQuery } from './queries';
import { childrenByParent } from './tree';

interface Props {
  form: UseFormReturn<ItemValues>;
  items: readonly Item[];
  /** The item being edited; its material and source stay choices after they were retired or marked obsolete. */
  item?: Item;
  /** Set when the source is settled. */
  hideSource?: boolean;
}

/** The fields a new item and an edited one share. */
export function ItemFields({ form, items, item, hideSource }: Props) {
  const { t } = useTranslation('parts');
  const fieldError = useFieldError();
  const materials = useQuery(activeMaterialsQuery(usePartNumbers()));
  const [type, parentId] = useWatch({ control: form.control, name: ['type', 'parentId'] });
  const { errors } = form.formState;
  const sources = (childrenByParent(items).get(parentId) ?? []).filter((i) => i.type === 'multibody' && (i.status === 'active' || i.id === item?.sourceId));
  const choices = (materials.data ?? []).map((m) => ({ value: m.id, label: m.name }));
  if (item?.material && !choices.some((c) => c.value === item.material?.id)) {
    choices.push({ value: item.material.id, label: materials.data ? t('retiredMaterial', { name: item.material.name }) : item.material.name });
  }
  return (
    <>
      <FormField label={t('name')} required errorText={fieldError(errors.name)}>
        <Input {...form.register('name')} autoComplete="off" />
      </FormField>
      <FormField label={t('description')} errorText={fieldError(errors.description)}>
        <Textarea autoresize rows={2} {...form.register('description')} />
      </FormField>
      {hasSourceAndRevision(type) && !hideSource && (
        <Controller
          control={form.control}
          name="sourceId"
          render={({ field }) => (
            <SelectField
              label={t('source')}
              helperText={t(sources.length ? 'sourceHelp' : 'noSources')}
              errorText={fieldError(errors.sourceId)}
              name={field.name}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              placeholder={t('noSource')}
              options={sources.map((s) => ({ value: s.id, label: s.status === 'active' ? itemOption(s).label : t('obsoleteSource', { name: itemOption(s).label }) }))}
            />
          )}
        />
      )}
      {hasMaterial(type) && (
        <Controller
          control={form.control}
          name="materialId"
          render={({ field }) => (
            <SelectField
              label={t('material')}
              errorText={fieldError(errors.materialId)}
              name={field.name}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              placeholder={t('noMaterial')}
              options={choices}
            />
          )}
        />
      )}
      {hasMaterial(type) && materials.isError && <ErrorAlert error={materials.error} onRetry={() => void materials.refetch()} />}
      {hasSourceAndRevision(type) && (
        <FormField label={t('revision')} helperText={t('revisionHelp')} errorText={fieldError(errors.revision)}>
          <Input inputMode="numeric" maxW="24" {...form.register('revision')} autoComplete="off" />
        </FormField>
      )}
    </>
  );
}

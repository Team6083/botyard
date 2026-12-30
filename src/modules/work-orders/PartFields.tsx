import { Input, SimpleGrid, Skeleton, Stack, Text } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { Controller, useWatch, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { usePartNumbers, type Item, type Project } from '../../api/part-numbers/client';
import { ErrorAlert } from '../../components/ErrorAlert';
import { FormField } from '../../components/ui/field';
import { useFieldError } from '../../components/ui/form';
import { Picker } from '../../components/ui/picker';
import { SelectField } from '../../components/ui/select';
import { hasMaterial } from '../parts/itemForm';
import { itemsQuery } from '../parts/queries';
import { projectsQuery } from '../projects/queries';
import { MaterialField } from './UsedField';
import { BY_HAND, type OrderValues } from './workOrderForm';

/** What the order says about an item: the same as the BOM sends. */
const partOf = (i: Item) => ({
  name: i.name,
  partNumber: i.partNumber,
  revision: i.revision ? String(i.revision) : '',
  material: i.material?.name ?? '',
  fileLocation: i.folderPath,
});
const NO_PART = { name: '', partNumber: '', revision: '', material: '', fileLocation: '' };

/** Which part to make: one of a project, which brings its data along, or one described by hand. */
export function PartFields({ form, index }: { form: UseFormReturn<OrderValues>; index: number }) {
  const { t } = useTranslation('work-orders');
  const fieldError = useFieldError();
  const projects = useQuery(projectsQuery(usePartNumbers()));
  const at = `items.${index}` as const;
  const chosen = useWatch({ control: form.control, name: `${at}.project` });
  const active = (projects.data ?? []).filter((p) => p.orgStatus !== 'archived');
  // Without a project there is nothing to choose from.
  const none = projects.isError || (projects.data !== undefined && active.length === 0);
  const project = active.find((p) => p.id === chosen);
  const byHand = chosen === BY_HAND || none;
  const errors = form.formState.errors.items?.[index]?.part;
  const { register, setValue, clearErrors } = form;
  return (
    <>
      <SimpleGrid columns={{ base: 1, md: 2 }} gap="4">
        {!none && (
          <SelectField
            label={t('project')}
            required
            value={chosen}
            placeholder={t('chooseProject')}
            errorText={chosen === '' ? fieldError(errors?.name) : undefined}
            onChange={(id) => {
              setValue(`${at}.project`, id, { shouldDirty: true });
              setValue(`${at}.itemId`, '');
              setValue(`${at}.part`, NO_PART, { shouldDirty: true });
              clearErrors(`${at}.part`);
            }}
            options={[...active.map((p) => ({ value: p.id, label: `${p.orgName} / ${p.name}` })), { value: BY_HAND, label: t('noProject') }]}
          />
        )}
        {byHand && <FormField label={t('partName')} required errorText={fieldError(errors?.name)}><Input autoComplete="off" {...register(`${at}.part.name`)} /></FormField>}
        {!byHand && project && <ItemPicker key={project.id} form={form} index={index} project={project} errorText={fieldError(errors?.name)} />}
      </SimpleGrid>
      {byHand && (
        <SimpleGrid columns={{ base: 1, md: 2 }} gap="4">
          <Controller
            control={form.control}
            name={`${at}.part.material`}
            render={({ field }) => <MaterialField value={field.value} onChange={field.onChange} errorText={fieldError(errors?.material)} />}
          />
          <FormField label={t('fileLocation')} helperText={t('fileLocationHelp')} errorText={fieldError(errors?.fileLocation)}><Input autoComplete="off" {...register(`${at}.part.fileLocation`)} /></FormField>
        </SimpleGrid>
      )}
    </>
  );
}

function ItemPicker({ form, index, project, errorText }: { form: UseFormReturn<OrderValues>; index: number; project: Project; errorText?: string }) {
  const { t } = useTranslation('work-orders');
  const items = useQuery(itemsQuery(usePartNumbers(), project));
  const at = `items.${index}` as const;
  const [itemId, part] = useWatch({ control: form.control, name: [`${at}.itemId`, `${at}.part`] });
  if (items.isError) return <ErrorAlert error={items.error} onRetry={() => void items.refetch()} />;
  // A copied part starts with its item, which needs the list.
  if (!items.data) return <Skeleton h="10" alignSelf="flex-end" />;
  const parts = items.data.filter((i) => i.status === 'active' && hasMaterial(i.type)).sort((a, b) => a.partNumber.localeCompare(b.partNumber));
  const facts = [part.revision && t('revisionNo', { revision: part.revision }), part.material, part.fileLocation].filter(Boolean);
  return (
    <Stack gap="1">
      <Picker
        label={t('part')}
        placeholder={t('partSearch')}
        options={parts.map((i) => ({ value: i.id, label: `${i.partNumber} ${i.name}`, detail: i.material?.name }))}
        defaultValue={itemId}
        errorText={errorText}
        onChange={(id) => {
          const item = parts.find((i) => i.id === id);
          form.setValue(`${at}.itemId`, item?.id ?? '');
          form.setValue(`${at}.part`, item ? partOf(item) : NO_PART, { shouldDirty: true });
          form.clearErrors(`${at}.part`);
        }}
      />
      {itemId && facts.length > 0 && <Text textStyle="sm" color="fg.muted" overflowWrap="anywhere">{facts.join(' · ')}</Text>}
    </Stack>
  );
}

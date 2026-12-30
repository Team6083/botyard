import { Input, SimpleGrid, Textarea } from '@chakra-ui/react';
import type { ComboboxMember } from '@team6083/ui';
import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useWorkOrders } from '../../../api/work-orders/client';
import { FormField } from '../../../components/ui/field';
import { useFieldError } from '../../../components/ui/form';
import { PersonPicker } from '../../projects/PersonPicker';
import { peopleSearch } from '../access';
import type { JobValues } from './form';
import type { JobField } from './rules';
import { VendorFields } from './VendorFields';

interface Props {
  form: UseFormReturn<JobValues>;
  /** Those that may be changed; the others are left out, except the name of the vendor, which stays in sight. */
  fields: readonly JobField[];
  assignee?: ComboboxMember;
}

/** The fields of a job. Give it another key when the form starts over from other values. */
export function JobFields({ form, fields, assignee }: Props) {
  const { t } = useTranslation('work-orders');
  const api = useWorkOrders();
  const fieldError = useFieldError();
  const { register, formState: { errors } } = form;
  return (
    <>
      {fields.includes('vendorContact') && <VendorFields form={form} fixedName={!fields.includes('vendorName')} />}
      <SimpleGrid columns={{ base: 1, md: 2 }} gap="4">
        {fields.includes('expectedAt') && <FormField label={t('outsource.expectedAt')} helperText={t('outsource.expectedAtHelp')} errorText={fieldError(errors.expectedAt)}><Input type="date" {...register('expectedAt')} /></FormField>}
        {fields.includes('assignee') && (
          <PersonPicker
            search={peopleSearch(api)}
            label={t('assignee')}
            helperText={t('outsource.assigneeHelp')}
            initial={assignee}
            errorText={fieldError(errors.assigneeId)}
            onChange={(id) => form.setValue('assigneeId', id)}
          />
        )}
      </SimpleGrid>
      {fields.includes('note') && <FormField label={t('note')} helperText={t('outsource.noteHelp')} errorText={fieldError(errors.note)}><Textarea autoresize rows={3} {...register('note')} /></FormField>}
    </>
  );
}

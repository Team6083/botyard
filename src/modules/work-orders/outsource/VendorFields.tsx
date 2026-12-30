import { Input, SimpleGrid } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { useWatch, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useWorkOrders } from '../../../api/work-orders/client';
import { FormField } from '../../../components/ui/field';
import { useFieldError } from '../../../components/ui/form';
import { ChoiceField } from '../ChoiceField';
import type { JobValues } from './form';
import { vendorsQuery } from './queries';

/** Who makes the job: a vendor of an earlier one, which brings its contact along, or a new one. */
export function VendorFields({ form, fixedName }: { form: UseFormReturn<JobValues>; fixedName: boolean }) {
  const { t } = useTranslation('work-orders');
  const fieldError = useFieldError();
  const vendors = useQuery({ ...vendorsQuery(useWorkOrders()), enabled: !fixedName });
  const name = useWatch({ control: form.control, name: 'vendor.name' });
  const errors = form.formState.errors.vendor;
  const choose = (next: string, chosen: boolean) => {
    form.setValue('vendor.name', next, { shouldDirty: true });
    form.clearErrors('vendor.name');
    // A contact never stays behind with another vendor.
    if (chosen) form.setValue('vendor.contact', vendors.data?.find((v) => v.name === next)?.contact ?? '', { shouldDirty: true });
  };
  return (
    <SimpleGrid columns={{ base: 1, md: 2 }} gap="4">
      {fixedName ? (
        <FormField label={t('outsource.vendorName')} helperText={t('outsource.vendorFixed')} errorText={fieldError(errors?.name)}><Input readOnly variant="subtle" value={name} /></FormField>
      ) : (
        <ChoiceField
          label={t('outsource.vendorName')}
          required
          value={name}
          onChange={choose}
          options={(vendors.data ?? []).map((v) => v.name)}
          placeholder={t('outsource.vendorChoose')}
          otherOption={t('outsource.vendorNew')}
          otherLabel={t('outsource.vendorNewName')}
          helperText={vendors.isError ? t('outsource.vendorsFailed') : undefined}
          errorText={fieldError(errors?.name)}
        />
      )}
      <FormField label={t('outsource.vendorContact')} helperText={t('outsource.vendorContactHelp')} errorText={fieldError(errors?.contact)}><Input autoComplete="off" {...form.register('vendor.contact')} /></FormField>
    </SimpleGrid>
  );
}

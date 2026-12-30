import { Input, SimpleGrid, Textarea } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { toaster } from '@team6083/ui';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { hasCode, isVersionConflict } from '../../api/errors';
import { nameProfile } from '../../api/personName';
import { useBase } from '../../api/useBase';
import type { WorkOrder } from '../../api/work-orders/client';
import { ErrorAlert } from '../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import { FormField } from '../../components/ui/field';
import { useFieldError, useServerFieldErrors } from '../../components/ui/form';
import { SelectField } from '../../components/ui/select';
import { AssigneeField } from './AssigneeField';
import { PRIORITIES } from './filters';
import { workOrderNo } from './paths';
import { ProcessField } from './ProcessField';
import { useAcceptWorkOrder, useLoadWorkOrder, useUpdateWorkOrder } from './queries';
import { acceptFields, editableFields } from './rules';
import { StockField } from './StockField';
import { useTexts } from './texts';
import { MaterialField, UsedField } from './UsedField';
import { useViewer } from './useWorkshops';
import { patchBody, valuesOf, workOrderSchema } from './workOrderForm';

interface Props {
  open: boolean;
  onClose: () => void;
  workOrder: WorkOrder;
  /** Accepting settles how it is made along the way; editing changes what the user may change now. */
  mode: 'edit' | 'accept';
}

export function WorkOrderDialog({ open, onClose, workOrder, mode }: Props) {
  const { t } = useTranslation('work-orders');
  return (
    <AppDialog open={open} onClose={onClose} size="lg" title={t(mode === 'edit' ? 'editTitle' : 'acceptTitle', { no: workOrderNo(workOrder) })}>
      <WorkOrderForm workOrder={workOrder} mode={mode} onClose={onClose} />
    </AppDialog>
  );
}

function WorkOrderForm({ workOrder, mode, onClose }: Omit<Props, 'open'>) {
  const { t } = useTranslation('work-orders');
  const { known } = useTexts();
  const viewer = useViewer();
  const update = useUpdateWorkOrder();
  const accept = useAcceptWorkOrder();
  const save = mode === 'edit' ? update : accept;
  const form = useForm({ resolver: zodResolver(workOrderSchema), defaultValues: valuesOf(workOrder) });
  const { base, loading, loadLatest } = useBase({
    current: workOrder,
    load: useLoadWorkOrder(workOrder.id),
    onLoaded: (latest) => {
      form.reset(valuesOf(latest));
      save.reset();
    },
  });
  const groups = mode === 'edit' ? editableFields(base, viewer(base)) : acceptFields;
  const fieldError = useFieldError();
  const rest = useServerFieldErrors(form, save.error);
  const { errors } = form.formState;
  const { register, control } = form;
  const [stockPartId, stockSpec] = useWatch({ control, name: ['stockPartId', 'stockSpec'] });
  const submit = form.handleSubmit((values) => {
    const patch = patchBody(base, values, groups);
    if (mode === 'edit' && Object.keys(patch).length === 0) return onClose();
    save.mutate({ base, patch }, {
      onSuccess: () => {
        toaster.success({ title: t(mode === 'edit' ? 'common:saved' : 'done.accept') });
        onClose();
      },
    });
  });
  return (
    <DialogForm submitLabel={t(mode === 'edit' ? 'common:actions.save' : 'action.accept')} pending={save.isPending} locked={isVersionConflict(save.error)} onSubmit={submit}>
      {groups.includes('part') && (
        <SimpleGrid columns={{ base: 1, md: 2 }} gap="4">
          <FormField label={t('partName')} required errorText={fieldError(errors.part?.name)}><Input autoComplete="off" {...register('part.name')} /></FormField>
          <FormField label={t('partNumber')} errorText={fieldError(errors.part?.partNumber)}><Input autoComplete="off" {...register('part.partNumber')} /></FormField>
          <FormField label={t('revision')} errorText={fieldError(errors.part?.revision)}><Input autoComplete="off" {...register('part.revision')} /></FormField>
          <Controller key={`material ${base.version}`} control={control} name="part.material" render={({ field }) => <MaterialField value={field.value} onChange={field.onChange} errorText={fieldError(errors.part?.material)} />} />
          <FormField label={t('fileLocation')} helperText={t('fileLocationHelp')} errorText={fieldError(errors.part?.fileLocation)}><Input autoComplete="off" {...register('part.fileLocation')} /></FormField>
        </SimpleGrid>
      )}
      {groups.includes('request') && (
        <>
          <SimpleGrid columns={{ base: 1, md: 2 }} gap="4">
            <FormField label={t('quantity')} required errorText={fieldError(errors.quantity)}><Input inputMode="numeric" autoComplete="off" {...register('quantity')} /></FormField>
            <FormField label={t('dueDate')} errorText={fieldError(errors.dueDate)}><Input type="date" {...register('dueDate')} /></FormField>
          </SimpleGrid>
          <FormField label={t('note')} errorText={fieldError(errors.note)}><Textarea autoresize rows={2} {...register('note')} /></FormField>
        </>
      )}
      {groups.includes('making') && (
        <SimpleGrid columns={{ base: 1, md: 2 }} gap="4">
          <Controller
            control={control}
            name="processId"
            render={({ field }) => (
              <ProcessField
                workshop={base.workshop}
                value={field.value}
                onChange={field.onChange}
                current={base.process}
                helperText={t('processHelp')}
                errorText={fieldError(errors.processId)}
              />
            )}
          />
          <StockField
            key={`stock ${base.version}`}
            workshop={base.workshop}
            value={{ stockPartId, stockSpec }}
            onChange={(stock) => {
              form.setValue('stockPartId', stock.stockPartId);
              form.setValue('stockSpec', stock.stockSpec);
              form.clearErrors(['stockPartId', 'stockSpec']);
            }}
            errorText={fieldError(errors.stockPartId ?? errors.stockSpec)}
          />
          <Controller key={`source ${base.version}`} control={control} name="stockSource" render={({ field }) => <UsedField kind="stockSource" value={field.value} onChange={field.onChange} errorText={fieldError(errors.stockSource)} />} />
          {groups.includes('machine') && <Controller key={`machine ${base.version}`} control={control} name="machine" render={({ field }) => <UsedField kind="machine" value={field.value} onChange={field.onChange} errorText={fieldError(errors.machine)} />} />}
        </SimpleGrid>
      )}
      {groups.includes('planning') && (
        <>
          <AssigneeField
            // Loading the latest may bring another assignee.
            key={base.version}
            initial={base.assignee ? { ...nameProfile(base.assignee), id: base.assignee.id } : undefined}
            errorText={fieldError(errors.assigneeId)}
            onChange={(id) => form.setValue('assigneeId', id)}
          />
          <Controller
            control={control}
            name="priority"
            render={({ field }) => <SelectField label={t('priority.label')} value={field.value} onChange={field.onChange} options={PRIORITIES.map((p) => ({ value: p, label: known('priority', p) }))} />}
          />
        </>
      )}
      {groups.includes('fulfillment') && (
        <Controller
          control={control}
          name="fulfillment"
          render={({ field }) => (
            <SelectField
              label={t('fulfillment.label')}
              helperText={t('fulfillmentHelp')}
              value={field.value}
              onChange={field.onChange}
              options={(['in_house', 'outsourced'] as const).map((f) => ({ value: f, label: known('fulfillment', f) }))}
            />
          )}
        />
      )}
      <ErrorAlert
        error={save.error}
        issues={rest}
        // The status moved on, so other fields may be changed now.
        onLoadLatest={loadLatest}
        loadingLatest={loading}
        onRetry={hasCode(save.error, 'invalid_transition') ? loadLatest : undefined}
      />
    </DialogForm>
  );
}

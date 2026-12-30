import { Alert, Box, Button, HStack, Input, SimpleGrid, Stack, Text } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { toaster } from '@team6083/ui';
import { useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useBase } from '../../../api/useBase';
import type { OutsourceJob } from '../../../api/work-orders/client';
import { ErrorAlert } from '../../../components/ErrorAlert';
import { AppDialog, DialogForm } from '../../../components/ui/dialog';
import { FormField } from '../../../components/ui/field';
import { useFieldError, useServerFieldErrors } from '../../../components/ui/form';
import { outsourceJobNo, workOrderNo } from '../paths';
import { useViewer } from '../useWorkshops';
import { receiveItems, receiveSchema, receiveValuesOf } from './form';
import { useLoadOutsourceJob, useReceive } from './queries';
import { refusedWorkOrders } from './refused';
import { RefusedWorkOrders } from './RefusedWorkOrders';
import { receivable } from './rules';

interface Props {
  open: boolean;
  onClose: () => void;
  job: OutsourceJob;
}

export function ReceiveDialog({ open, onClose, job }: Props) {
  const { t } = useTranslation('work-orders');
  return (
    <AppDialog open={open} onClose={onClose} size="lg" title={t('outsource.receiveTitle', { no: outsourceJobNo(job) })}>
      <ReceiveForm job={job} onClose={onClose} />
    </AppDialog>
  );
}

function ReceiveForm({ job, onClose }: Omit<Props, 'open'>) {
  const { t } = useTranslation('work-orders');
  const viewer = useViewer()(job);
  const fieldError = useFieldError();
  const save = useReceive(job.id);
  const form = useForm({ resolver: zodResolver(receiveSchema), defaultValues: receiveValuesOf(receivable(job, viewer)) });
  const { base, loading, loadLatest } = useBase({
    current: job,
    load: useLoadOutsourceJob(job.id),
    onLoaded: (latest) => {
      form.reset(receiveValuesOf(receivable(latest, viewer)));
      save.reset();
    },
  });
  const workOrders = receivable(base, viewer);
  // This sends no version, so nothing stops two people from reporting the same parts but seeing it here.
  const left = (j: OutsourceJob) => JSON.stringify(receivable(j, viewer).map((w) => [w.id, w.counts.remaining]));
  const outdated = !save.isPending && !save.isSuccess && left(job) !== left(base);
  // Lines may have been left out, so the server counts other places than the form.
  const sent = save.variables?.items;
  const rename = useCallback(
    (field: string) =>
      field.replace(/^items\[(\d+)\]/, (whole, n: string) => {
        const line = form.getValues('lines').findIndex((l) => l.workOrderId === sent?.[Number(n)]?.workOrderId);
        return line < 0 ? whole : `lines[${line}]`;
      }),
    [form, sent],
  );
  const rest = useServerFieldErrors(form, save.error, rename);
  const errors = form.formState.errors.lines;
  const submit = form.handleSubmit((values) => {
    const items = receiveItems(values);
    if (items.length === 0) return form.setError('root', { message: 'work-orders:outsource.receiveNothing' });
    save.mutate({ items }, {
      onSuccess: () => {
        toaster.success({ title: t('outsource.received') });
        onClose();
      },
    });
  });
  const clear = () => workOrders.forEach((_, i) => form.setValue(`lines.${i}.quantity`, '', { shouldDirty: true }));
  return (
    <DialogForm submitLabel={t('outsource.receive')} pending={save.isPending} locked={workOrders.length === 0} onSubmit={submit}>
      <HStack justify="space-between" align="start">
        <Text>{t('outsource.receiveHelp')}</Text>
        {workOrders.length > 1 && <Button size="xs" variant="outline" flexShrink="0" onClick={clear}>{t('outsource.clearAll')}</Button>}
      </HStack>
      {outdated && (
        <Alert.Root alignItems="center" status="warning">
          <Alert.Indicator />
          <Alert.Content><Alert.Description>{t('outsource.receiveOutdated')}</Alert.Description></Alert.Content>
          <Button size="sm" variant="outline" loading={loading} onClick={loadLatest}>{t('common:actions.loadLatest')}</Button>
        </Alert.Root>
      )}
      {workOrders.map((w, i) => (
        <Stack key={w.id} role="group" aria-label={workOrderNo(w)} gap="2" borderTopWidth="1px" pt="3">
          <Box>
            <Text fontWeight="medium" overflowWrap="anywhere">{`${workOrderNo(w)} ${w.part.name}`}</Text>
            <Text textStyle="sm" color="fg.muted">{`${t('counts.remaining')} ${w.counts.remaining}`}</Text>
          </Box>
          <SimpleGrid templateColumns="7rem 1fr" gap="4">
            <FormField label={t('outsource.receivedNow')} errorText={fieldError(errors?.[i]?.quantity ?? errors?.[i]?.workOrderId)}><Input inputMode="numeric" autoComplete="off" {...form.register(`lines.${i}.quantity`)} /></FormField>
            <FormField label={t('note')} errorText={fieldError(errors?.[i]?.note)}><Input autoComplete="off" {...form.register(`lines.${i}.note`)} /></FormField>
          </SimpleGrid>
        </Stack>
      ))}
      {form.formState.errors.root && <Text color="fg.error" role="alert">{fieldError(form.formState.errors.root)}</Text>}
      <ErrorAlert error={save.error} issues={rest}>
        <RefusedWorkOrders ids={refusedWorkOrders(save.error).ids} workOrders={workOrders} />
      </ErrorAlert>
    </DialogForm>
  );
}

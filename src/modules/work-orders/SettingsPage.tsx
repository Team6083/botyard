import { Badge, Button, Input, Stack } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { DataTable, EmptyState, TitleBar, toaster, type DataColumn } from '@team6083/ui';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { LuCog, LuPencil, LuPlus } from 'react-icons/lu';
import { z } from 'zod';
import { isVersionConflict } from '../../api/errors';
import { useBase } from '../../api/useBase';
import { body, ifMatch, useWorkOrders, type Process } from '../../api/work-orders/client';
import { ErrorAlert } from '../../components/ErrorAlert';
import { pageState } from '../../components/PageStates';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import { FormField } from '../../components/ui/field';
import { requiredText, useFieldError, useServerFieldErrors } from '../../components/ui/form';
import { SelectField } from '../../components/ui/select';
import { useDialogTarget } from '../../components/useDialogTarget';
import { NotFoundPage } from '../../pages/NotFoundPage';
import { AccessSection } from '../projects/AccessSection';
import { workshopAccess } from './access';
import { processesQuery } from './queries';
import { useWorkshops } from './useWorkshops';

export function SettingsPage() {
  const api = useWorkOrders();
  const { workshops } = useWorkshops();
  const mine = workshops.filter((w) => w.myScopes.includes('workshop:manage_settings') || w.myScopes.includes('workshop:manage_members'));
  if (mine.length === 0) return <NotFoundPage />;
  return (
    <Stack gap="8">
      {mine.map((w) => (
        <Stack key={w.key} gap="8">
          {/* While there is one workshop, nobody needs to know there could be more. */}
          {workshops.length > 1 && <TitleBar title={w.name} />}
          {w.myScopes.includes('workshop:manage_settings') && <Processes workshop={w.key} />}
          {w.myScopes.includes('workshop:manage_members') && <AccessSection access={workshopAccess(api, w)} />}
        </Stack>
      ))}
    </Stack>
  );
}

function Processes({ workshop }: { workshop: string }) {
  const { t } = useTranslation('work-orders');
  const processes = useQuery(processesQuery(useWorkOrders(), workshop));
  const [creating, setCreating] = useState(false);
  const editing = useDialogTarget<Process>();
  const columns: DataColumn<Process>[] = [
    { key: 'name', header: t('name'), priority: 'primary', cell: (p) => p.name },
    { key: 'status', header: t('processStatus.label'), width: '10rem', cell: (p) => <Badge colorPalette={p.status === 'active' ? 'green' : undefined}>{t(`processStatus.${p.status}`)}</Badge> },
    { key: 'order', header: t('sortOrder'), numeric: true, width: '8rem', cell: (p) => p.sortOrder },
  ];
  return (
    <Stack gap="3" as="section">
      <TitleBar
        title={t('processes')}
        description={t('processesHelp')}
        end={
          <Button size="sm" variant="outline" onClick={() => setCreating(true)}>
            <LuPlus />
            {t('newProcess')}
          </Button>
        }
      />
      {pageState(processes) ?? (
        <DataTable
          aria-label={t('processes')}
          rows={processes.data ?? []}
          columns={columns}
          getRowId={(p) => p.id}
          empty={<EmptyState icon={<LuCog />} title={t('noProcesses')} />}
          rowActions={(p) => [{ value: 'edit', label: t('common:actions.edit'), icon: <LuPencil />, onSelect: () => editing.show(p) }]}
        />
      )}
      <AppDialog open={creating} onClose={() => setCreating(false)} title={t('newProcess')}>
        <ProcessForm workshop={workshop} onClose={() => setCreating(false)} />
      </AppDialog>
      {editing.target && (
        <AppDialog open={editing.open} onClose={editing.close} title={t('editProcess', { name: editing.target.name })}>
          <ProcessForm
            workshop={workshop}
            process={editing.target}
            load={async () => (await processes.refetch({ throwOnError: true })).data?.find((p) => p.id === editing.target!.id)}
            onClose={editing.close}
          />
        </AppDialog>
      )}
    </Stack>
  );
}

const schema = z.object({
  name: requiredText(50),
  status: z.enum(['active', 'retired']),
  // May be negative: that is how to put one before the others, which start at 0.
  sortOrder: z.string().trim().min(1, 'common:fieldCodes.required').regex(/^(-?\d{1,6})?$/, 'common:fieldCodes.invalid'),
});
type Values = z.infer<typeof schema>;
const valuesOf = (p?: Process): Values => ({ name: p?.name ?? '', status: p?.status ?? 'active', sortOrder: String(p?.sortOrder ?? 0) });

function ProcessForm({ workshop: key, process, load, onClose }: { workshop: string; process?: Process; load?: () => Promise<Process | undefined>; onClose: () => void }) {
  const { t } = useTranslation('work-orders');
  const api = useWorkOrders();
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: ({ base, values: { name, status, sortOrder } }: { base?: Process; values: Values }) => {
      const change = { name, sortOrder: Number(sortOrder) };
      return base
        ? body(api.PATCH('/workshops/{key}/processes/{processId}', { params: { path: { key, processId: base.id }, header: ifMatch(base.version) }, body: { ...change, status } }))
        : body(api.POST('/workshops/{key}/processes', { params: { path: { key } }, body: change }));
    },
    // The names of processes show up on work orders too.
    onSettled: () => void client.invalidateQueries({ queryKey: ['work-orders'] }),
  });
  const form = useForm({ resolver: zodResolver(schema), defaultValues: valuesOf(process) });
  const { base, loading, loadLatest } = useBase({
    current: process,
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
      submitLabel={t(process ? 'common:actions.save' : 'common:actions.add')}
      pending={save.isPending}
      locked={!!process && isVersionConflict(save.error)}
      onSubmit={form.handleSubmit((values) =>
        save.mutate({ base, values }, {
          onSuccess: () => {
            toaster.success({ title: t(process ? 'common:saved' : 'common:added') });
            onClose();
          },
        }),
      )}
    >
      <FormField label={t('name')} required errorText={fieldError(errors.name)}><Input autoComplete="off" {...form.register('name')} /></FormField>
      {process && (
        <Controller
          control={form.control}
          name="status"
          render={({ field }) => (
            <SelectField label={t('processStatus.label')} value={field.value} onChange={field.onChange} options={(['active', 'retired'] as const).map((s) => ({ value: s, label: t(`processStatus.${s}`) }))} />
          )}
        />
      )}
      <FormField label={t('sortOrder')} required helperText={t('sortOrderHelp')} errorText={fieldError(errors.sortOrder)}><Input maxW="32" autoComplete="off" {...form.register('sortOrder')} /></FormField>
      <ErrorAlert error={save.error} issues={rest} onLoadLatest={process ? loadLatest : undefined} loadingLatest={loading} />
    </DialogForm>
  );
}

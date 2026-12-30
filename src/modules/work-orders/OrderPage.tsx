import { Button, Card, Input, Stack } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FactList, TitleBar, toaster } from '@team6083/ui';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { LuArrowLeft, LuPencil } from 'react-icons/lu';
import { useParams } from 'react-router';
import { z } from 'zod';
import { isVersionConflict } from '../../api/errors';
import { personName } from '../../api/personName';
import { useBase } from '../../api/useBase';
import { useWorkOrders, type Order } from '../../api/work-orders/client';
import { ErrorAlert } from '../../components/ErrorAlert';
import { pageState } from '../../components/PageStates';
import { RouteButton } from '../../components/RouteLinks';
import { AppDialog, DialogForm } from '../../components/ui/dialog';
import { FormField } from '../../components/ui/field';
import { requiredText, useFieldError, useServerFieldErrors } from '../../components/ui/form';
import { OrderProgress } from './OrderProgress';
import { orderNo, ordersPath } from './paths';
import { orderQuery, useRenameOrder } from './queries';
import { useTexts } from './texts';
import { useViewer } from './useWorkshops';
import { WorkBoard } from './WorkBoard';

export function OrderPage() {
  const { t } = useTranslation('work-orders');
  const { time, known } = useTexts();
  const { id = '' } = useParams();
  const viewer = useViewer();
  const order = useQuery(orderQuery(useWorkOrders(), id));
  const [renaming, setRenaming] = useState(false);
  const wait = pageState(order);
  if (wait || !order.data) return wait;
  const o = order.data;
  const { sub, scopes } = viewer(o);
  return (
    <Stack gap="6">
      <TitleBar
        level={1}
        start={<RouteButton to={ordersPath} variant="ghost" px="2" aria-label={t('backToOrders')}><LuArrowLeft /></RouteButton>}
        title={`${orderNo(o)} ${o.title}`}
        end={(o.requester.id === sub || scopes.includes('work_orders:manage')) && (
          <Button size="sm" variant="outline" onClick={() => setRenaming(true)}>
            <LuPencil />
            {t('rename')}
          </Button>
        )}
      />
      <Card.Root>
        <Card.Body>
          <FactList
            items={[
              { label: t('progress'), value: <OrderProgress order={o} /> },
              { label: t('requester'), value: personName(o.requester) },
              { label: t('createdAt'), value: time(o.createdAt) },
              { label: t('source'), value: known('system', o.source.system) },
              ...(o.source.projectKey ? [{ label: t('project'), value: o.source.projectKey }] : []),
              ...(o.source.bomReleaseNo ? [{ label: t('bomRelease'), value: `v${o.source.bomReleaseNo}` }] : []),
            ]}
          />
        </Card.Body>
      </Card.Root>
      <WorkBoard workOrders={o.workOrders} columns={['status', 'left', 'due', 'making', 'assignee']} details />
      <AppDialog open={renaming} onClose={() => setRenaming(false)} title={t('renameOrder', { no: orderNo(o) })}>
        <RenameForm order={o} onClose={() => setRenaming(false)} />
      </AppDialog>
    </Stack>
  );
}

const schema = z.object({ title: requiredText(100) });

function RenameForm({ order, onClose }: { order: Order; onClose: () => void }) {
  const { t } = useTranslation('work-orders');
  const api = useWorkOrders();
  const client = useQueryClient();
  const save = useRenameOrder();
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { title: order.title } });
  const { base, loading, loadLatest } = useBase({
    current: order,
    load: () => client.fetchQuery({ ...orderQuery(api, order.id), staleTime: 0 }),
    onLoaded: (latest) => {
      form.reset({ title: latest.title });
      save.reset();
    },
  });
  const rest = useServerFieldErrors(form, save.error);
  return (
    <DialogForm
      submitLabel={t('common:actions.save')}
      pending={save.isPending}
      locked={isVersionConflict(save.error)}
      onSubmit={form.handleSubmit(({ title }) =>
        save.mutate({ order: base, title }, {
          onSuccess: () => {
            toaster.success({ title: t('common:saved') });
            onClose();
          },
        }),
      )}
    >
      <FormField label={t('orderTitle')} required errorText={useFieldError()(form.formState.errors.title)}>
        <Input autoComplete="off" {...form.register('title')} />
      </FormField>
      <ErrorAlert error={save.error} issues={rest} onLoadLatest={loadLatest} loadingLatest={loading} />
    </DialogForm>
  );
}

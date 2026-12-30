import { Button, HStack, Stack } from '@chakra-ui/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { TitleBar, toaster } from '@team6083/ui';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { LuArrowLeft } from 'react-icons/lu';
import { useNavigate } from 'react-router';
import { nameProfile } from '../../../api/personName';
import type { WorkOrder } from '../../../api/work-orders/client';
import { RouteButton } from '../../../components/RouteLinks';
import { useServerFieldErrors } from '../../../components/ui/form';
import { NotFoundPage } from '../../../pages/NotFoundPage';
import { outsourceJobNo, outsourceJobPath, outsourcePath } from '../paths';
import { useWorkshops } from '../useWorkshops';
import { jobSchema } from './form';
import { JobFields } from './JobFields';
import { PickError } from './PickError';
import { useCreateOutsourceJob } from './queries';
import { JOB_FIELDS, MAX_WORK_ORDERS } from './rules';
import { WorkOrderPicker } from './WorkOrderPicker';

export function NewOutsourceJobPage() {
  const { t } = useTranslation('work-orders');
  const navigate = useNavigate();
  const { me, workshops } = useWorkshops();
  const workshop = workshops.find((w) => w.myScopes.includes('work_orders:manage'));
  const create = useCreateOutsourceJob();
  const form = useForm({ resolver: zodResolver(jobSchema), defaultValues: { vendor: { name: '', contact: '' }, expectedAt: '', assigneeId: me.sub, note: '' } });
  const [picked, setPicked] = useState<WorkOrder[]>([]);
  const rest = useServerFieldErrors(form, create.error);
  if (!workshop) return <NotFoundPage />;
  const submit = form.handleSubmit((v) =>
    create.mutate({ ...v, workshop: workshop.key, expectedAt: v.expectedAt || null, assigneeId: v.assigneeId || null, workOrderIds: picked.map((w) => w.id) }, {
      onSuccess: (job) => {
        toaster.success({ title: t('outsource.created', { no: outsourceJobNo(job) }) });
        void navigate(outsourceJobPath(job));
      },
    }),
  );
  return (
    <form noValidate onSubmit={(e) => void submit(e)}>
      <Stack gap="6">
        <TitleBar
          level={1}
          start={<RouteButton to={outsourcePath} variant="ghost" px="2" aria-label={t('outsource.back')}><LuArrowLeft /></RouteButton>}
          title={t('outsource.new')}
          description={t('outsource.newHelp')}
        />
        <JobFields form={form} fields={JOB_FIELDS} assignee={{ ...nameProfile(me), id: me.sub }} />
        <Stack gap="3" as="section">
          <TitleBar title={t('workOrders')} />
          <WorkOrderPicker workshop={workshop.key} picked={picked} onChange={setPicked} room={MAX_WORK_ORDERS} />
        </Stack>
        <PickError
          error={create.error}
          sent={create.variables?.workOrderIds}
          isShown={(field) => !rest.some((i) => i.field === field)}
          picked={picked}
          onChange={(left) => {
            setPicked(left);
            create.reset();
          }}
        />
        <HStack justify="flex-end">
          <RouteButton to={outsourcePath} variant="outline">{t('common:actions.cancel')}</RouteButton>
          <Button size="sm" type="submit" loading={create.isPending}>{t('outsource.create')}</Button>
        </HStack>
      </Stack>
    </form>
  );
}

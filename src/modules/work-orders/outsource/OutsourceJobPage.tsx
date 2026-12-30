import { Alert, Button, Card, HStack, IconButton, Menu, Portal, Stack, Text } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { EmptyState, FactList, TitleBar, toaster } from '@team6083/ui';
import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuArrowLeft, LuClipboardList, LuEllipsis, LuPencil, LuPlus, LuTrash2 } from 'react-icons/lu';
import { useParams } from 'react-router';
import { isVersionConflict } from '../../../api/errors';
import { personName } from '../../../api/personName';
import { useWorkOrders, type OutsourceJob, type WorkOrder } from '../../../api/work-orders/client';
import { LinkedText } from '../../../components/LinkedText';
import { pageState } from '../../../components/PageStates';
import { RouteAnchor, RouteButton } from '../../../components/RouteLinks';
import { AppDialog } from '../../../components/ui/dialog';
import { useErrorText } from '../../../components/useErrorText';
import { OutsourceJobHistory } from '../History';
import { outsourceJobNo, outsourcePath, workOrderNo, workOrderPath } from '../paths';
import { ReasonForm } from '../ReasonDialog';
import { useTexts } from '../texts';
import { useViewer } from '../useWorkshops';
import { WorkOrderTable } from '../WorkOrderTable';
import { AddWorkOrdersDialog } from './AddWorkOrdersDialog';
import { EditJobDialog } from './EditJobDialog';
import { JobBadges } from './JobBadges';
import { outsourceJobQuery, useCancelJob, useChangeWorkOrders, useLoadOutsourceJob } from './queries';
import { ReceiveDialog } from './ReceiveDialog';
import { canCancelJob, cancelJobNeedsReason, canChangeWorkOrders, editableJobFields, MAX_WORK_ORDERS, receivable, withoutProcess, type SettableStage } from './rules';
import { StageCard } from './StageCard';
import { StageDialog } from './StageDialog';

export function OutsourceJobPage() {
  const { id = '' } = useParams();
  const query = useQuery(outsourceJobQuery(useWorkOrders(), id));
  const wait = pageState(query);
  if (wait || !query.data) return wait;
  // A dialog left open must not carry over to another job.
  return <Details key={query.data.id} job={query.data} refresh={() => void query.refetch()} />;
}

type Dialog = { kind: 'edit' | 'add' | 'receive' | 'cancel' } | { kind: 'stage'; to: SettableStage };

function Details({ job, refresh }: { job: OutsourceJob; refresh: () => void }) {
  const { t } = useTranslation('work-orders');
  const errorText = useErrorText();
  const viewer = useViewer()(job);
  const no = outsourceJobNo(job);
  const members = useChangeWorkOrders();
  // The last dialog stays while it fades out.
  const [dialog, setDialog] = useState<Dialog>({ kind: 'edit' });
  const [open, setOpen] = useState(false);
  const show = (next: Dialog) => {
    setDialog(next);
    setOpen(true);
  };
  const close = () => setOpen(false);
  const changing = canChangeWorkOrders(job, viewer);
  const remove = (w: WorkOrder) =>
    members.mutate({ base: job, remove: [w.id] }, {
      onSuccess: () => toaster.success({ title: t('outsource.removedDone', { no: workOrderNo(w) }), description: t('outsource.removedHelp') }),
      onError: (error) => toaster.error({ title: isVersionConflict(error) ? t('common:changedMeanwhile') : errorText(error) }),
    });
  return (
    <Stack gap="6">
      <TitleBar
        level={1}
        start={<RouteButton to={outsourcePath} variant="ghost" px="2" aria-label={t('outsource.back')}><LuArrowLeft /></RouteButton>}
        title={`${no} ${job.vendor.name}`}
        after={<JobBadges job={job} />}
        end={
          <HStack>
            {editableJobFields(job, viewer).length > 0 && (
              <Button size="sm" variant="outline" onClick={() => show({ kind: 'edit' })}>
                <LuPencil />
                {t('common:actions.edit')}
              </Button>
            )}
            {canCancelJob(job, viewer) && (
              <Menu.Root>
                <Menu.Trigger asChild>
                  <IconButton size="sm" variant="outline" aria-label={t('more')}><LuEllipsis /></IconButton>
                </Menu.Trigger>
                <Portal>
                  <Menu.Positioner>
                    <Menu.Content>
                      <Menu.Item value="cancel" color="fg.error" onSelect={() => show({ kind: 'cancel' })}>{t('outsource.cancel')}</Menu.Item>
                    </Menu.Content>
                  </Menu.Positioner>
                </Portal>
              </Menu.Root>
            )}
          </HStack>
        }
      />
      {changing && <Missing job={job} />}
      <Facts job={job} />
      <StageCard
        job={job}
        viewer={viewer}
        onStage={(to) => show({ kind: 'stage', to })}
        onReceive={receivable(job, viewer).length > 0 ? () => {
          show({ kind: 'receive' });
          // What is left to make may have changed since the page was read.
          refresh();
        } : undefined}
      />
      <Stack gap="3" as="section">
        <TitleBar
          title={t('workOrders')}
          end={changing && job.workOrders.length < MAX_WORK_ORDERS && (
            <Button size="sm" variant="outline" onClick={() => show({ kind: 'add' })}>
              <LuPlus />
              {t('outsource.add')}
            </Button>
          )}
        />
        <WorkOrderTable
          workOrders={job.workOrders}
          empty={<EmptyState icon={<LuClipboardList />} title={t('outsource.empty')} />}
          rowActions={changing ? (w) => [{ value: 'remove', label: t('outsource.remove'), icon: <LuTrash2 />, disabled: members.isPending, onSelect: () => remove(w) }] : undefined}
        />
      </Stack>
      <OutsourceJobHistory job={job} />

      {dialog.kind === 'edit' && <EditJobDialog open={open} onClose={close} job={job} />}
      {dialog.kind === 'add' && <AddWorkOrdersDialog open={open} onClose={close} job={job} />}
      {dialog.kind === 'receive' && <ReceiveDialog open={open} onClose={close} job={job} />}
      {dialog.kind === 'stage' && <StageDialog open={open} onClose={close} job={job} to={dialog.to} />}
      <AppDialog size="sm" open={open && dialog.kind === 'cancel'} onClose={close} title={t('ask.cancel.title', { no })}>
        <CancelForm job={job} onClose={close} />
      </AppDialog>
    </Stack>
  );
}

/** What has to be done before the job can be confirmed. */
function Missing({ job }: { job: OutsourceJob }) {
  const { t } = useTranslation('work-orders');
  const missing = withoutProcess(job);
  if (job.workOrders.length > 0 && missing.length === 0) return null;
  return (
    <Alert.Root status={missing.length > 0 ? 'warning' : 'info'}>
      <Alert.Indicator />
      <Alert.Description>
        {missing.length === 0 ? t('errors.job_empty') : t('outsource.needsProcess')}
        {missing.map((w, i) => (
          <Fragment key={w.id}>
            {i > 0 ? ' · ' : ' '}
            <RouteAnchor to={workOrderPath(w)}>{`${workOrderNo(w)} ${w.part.name}`}</RouteAnchor>
          </Fragment>
        ))}
      </Alert.Description>
    </Alert.Root>
  );
}

function Facts({ job: j }: { job: OutsourceJob }) {
  const { t } = useTranslation('work-orders');
  const { day, time } = useTexts();
  const none = <Text color="fg.muted">—</Text>;
  return (
    <Card.Root>
      <Card.Body>
        <Stack gap="4">
          <FactList
            minChildWidth={{ base: '9rem', md: '14rem' }}
            items={[
              { label: t('outsource.vendorName'), value: j.vendor.name },
              { label: t('outsource.vendorContact'), value: j.vendor.contact || none },
              { label: t('outsource.expectedAt'), value: j.expectedAt ? day(j.expectedAt) : none },
              { label: t('assignee'), value: j.assignee ? personName(j.assignee) : t('people.unassigned') },
              { label: t('progress'), value: t('progressOf', { ...j.progress }) },
              { label: t('counts.remaining'), value: j.progress.remaining },
              ...(j.progress.cancelled > 0 ? [{ label: t('status.cancelled'), value: j.progress.cancelled }] : []),
              { label: t('outsource.createdBy'), value: personName(j.createdBy) },
              { label: t('outsource.createdAt'), value: time(j.createdAt) },
            ]}
          />
          {j.note && (
            <Stack gap="1">
              <Text textStyle="sm" color="fg.muted">{t('note')}</Text>
              <LinkedText>{j.note}</LinkedText>
            </Stack>
          )}
        </Stack>
      </Card.Body>
    </Card.Root>
  );
}

function CancelForm({ job, onClose }: { job: OutsourceJob; onClose: () => void }) {
  const { t } = useTranslation('work-orders');
  const save = useCancelJob();
  return (
    <ReasonForm
      current={job}
      load={useLoadOutsourceJob(job.id)}
      save={save}
      send={(base, reason, onSuccess) => save.mutate({ base, reason }, { onSuccess })}
      required={cancelJobNeedsReason}
      body={(base) => {
        const count = base.workOrders.filter((w) => w.status !== 'cancelled' && w.status !== 'completed').length;
        return (
          <>
            {count > 0 && <Text>{t('outsource.cancelFrees', { count })}</Text>}
            <Text>{t('outsource.cancelFinal')}</Text>
          </>
        );
      }}
      submitLabel={t('outsource.cancel')}
      danger
      doneText={t('done.cancel')}
      onClose={onClose}
    />
  );
}

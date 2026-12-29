import { Alert, Button, Card, HStack, IconButton, Menu, Portal, Stack, Text } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { FactList, TitleBar, toaster, type Fact } from '@team6083/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuArrowLeft, LuEllipsis, LuPencil } from 'react-icons/lu';
import { useParams } from 'react-router';
import { isVersionConflict } from '../../api/errors';
import { personName } from '../../api/personName';
import { useWorkOrders, type WorkOrder, type WorkOrderRecord } from '../../api/work-orders/client';
import { CopyText } from '../../components/CopyText';
import { ExternalLink } from '../../components/ExternalLink';
import { pageState } from '../../components/PageStates';
import { RouteAnchor, RouteButton } from '../../components/RouteLinks';
import { useErrorText } from '../../components/useErrorText';
import { History } from './History';
import { orderNo, orderPath, workOrderNo, workOrdersPath } from './paths';
import { useStep, workOrderQuery, type ReasonStep } from './queries';
import { ReasonDialog } from './ReasonDialog';
import { RecordDialog } from './RecordDialog';
import { Records } from './Records';
import { actionsFor, editableFields, type Action } from './rules';
import { StatusBadges } from './StatusBadges';
import { useTexts } from './texts';
import { useViewer } from './useWorkshops';
import { WorkOrderDialog } from './WorkOrderDialog';

export function WorkOrderPage() {
  const { id = '' } = useParams();
  const query = useQuery(workOrderQuery(useWorkOrders(), id));
  const wait = pageState(query);
  if (wait || !query.data) return wait;
  // A dialog left open must not carry over to another work order.
  return <Details key={query.data.id} workOrder={query.data} />;
}

type Dialog = { kind: 'edit' | 'accept' | 'production' | 'inspection' } | { kind: 'reason'; step: ReasonStep | { void: WorkOrderRecord } };

/** The steps in the menu, the ones in sight being those that move the work on. */
const MENU: ReasonStep[] = ['return', 'closeShort', 'reopen', 'cancel'];

function Details({ workOrder: w }: { workOrder: WorkOrder }) {
  const { t } = useTranslation('work-orders');
  const errorText = useErrorText();
  const viewer = useViewer()(w);
  const actions = actionsFor(w, viewer);
  const can = (a: Action) => actions.includes(a);
  const step = useStep();
  // The last dialog stays while it fades out.
  const [dialog, setDialog] = useState<Dialog>({ kind: 'edit' });
  const [open, setOpen] = useState(false);
  const show = (next: Dialog) => {
    setDialog(next);
    setOpen(true);
  };
  const close = () => setOpen(false);
  const go = (name: 'start' | 'resubmit') =>
    step.mutate({ base: w, step: name }, {
      onSuccess: () => toaster.success({ title: t(`done.${name}`) }),
      onError: (error) => toaster.error({ title: isVersionConflict(error) ? t('common:changedMeanwhile') : errorText(error) }),
    });
  const menu = MENU.filter(can);
  return (
    <Stack gap="6">
      <TitleBar
        level={1}
        start={<RouteButton to={workOrdersPath} variant="ghost" px="2" aria-label={t('backToWorkOrders')}><LuArrowLeft /></RouteButton>}
        title={`${workOrderNo(w)} ${w.part.name}`}
        after={<StatusBadges workOrder={w} />}
        end={
          <HStack>
            {can('accept') && <Button size="sm" onClick={() => show({ kind: 'accept' })}>{t('action.accept')}</Button>}
            {can('resubmit') && <Button size="sm" loading={step.isPending} onClick={() => go('resubmit')}>{t('action.resubmit')}</Button>}
            {can('start') && <Button size="sm" loading={step.isPending} onClick={() => go('start')}>{t('action.start')}</Button>}
            {editableFields(w, viewer).length > 0 && (
              <Button size="sm" variant="outline" onClick={() => show({ kind: 'edit' })}>
                <LuPencil />
                {t('common:actions.edit')}
              </Button>
            )}
            {menu.length > 0 && (
              <Menu.Root>
                <Menu.Trigger asChild>
                  <IconButton size="sm" variant="outline" aria-label={t('more')}><LuEllipsis /></IconButton>
                </Menu.Trigger>
                <Portal>
                  <Menu.Positioner>
                    <Menu.Content>
                      {menu.map((name) => (
                        <Menu.Item key={name} value={name} color={name === 'cancel' ? 'fg.error' : undefined} onSelect={() => show({ kind: 'reason', step: name })}>{t(`action.${name}`)}</Menu.Item>
                      ))}
                    </Menu.Content>
                  </Menu.Positioner>
                </Portal>
              </Menu.Root>
            )}
          </HStack>
        }
      />
      {w.statusReason && (
        <Alert.Root status={w.status === 'returned' ? 'warning' : 'info'}>
          <Alert.Indicator />
          <Alert.Description whiteSpace="pre-wrap" overflowWrap="anywhere">{t('reasonIs', { reason: w.statusReason })}</Alert.Description>
        </Alert.Root>
      )}
      {w.status === 'accepted' && w.fulfillment === 'in_house' && !w.process && (
        <Alert.Root status="warning">
          <Alert.Indicator />
          <Alert.Description>{t('needsProcess')}</Alert.Description>
        </Alert.Root>
      )}
      {w.status === 'accepted' && w.fulfillment === 'outsourced' && (
        <Alert.Root status="info">
          <Alert.Indicator />
          <Alert.Description>{t('errors.outsource_job_required')}</Alert.Description>
        </Alert.Root>
      )}
      <Card.Root>
        <Card.Body>
          <FactList
            minChildWidth="7rem"
            items={[
              { label: t('quantity'), value: w.quantity },
              ...(['passed', 'awaitingInspection', 'remaining', 'produced', 'rework', 'scrapped'] as const).map((k) => ({ label: t(`counts.${k}`), value: w.counts[k] })),
            ]}
          />
        </Card.Body>
      </Card.Root>
      <Card.Root>
        <Card.Body>
          <Stack gap="4">
            <FactList minChildWidth="14rem" items={useFacts(w)} />
            {w.note && (
              <Stack gap="1">
                <Text textStyle="sm" color="fg.muted">{t('note')}</Text>
                <Text whiteSpace="pre-wrap" overflowWrap="anywhere">{w.note}</Text>
              </Stack>
            )}
          </Stack>
        </Card.Body>
      </Card.Root>
      <Records
        workOrder={w}
        onVoid={(record) => show({ kind: 'reason', step: { void: record } })}
        actions={
          <HStack>
            {can('produce') && <Button size="sm" variant="outline" onClick={() => show({ kind: 'production' })}>{t('action.produce')}</Button>}
            {can('inspect') && <Button size="sm" variant="outline" onClick={() => show({ kind: 'inspection' })}>{t('action.inspect')}</Button>}
          </HStack>
        }
      />
      <History workOrder={w} />

      {(dialog.kind === 'edit' || dialog.kind === 'accept') && <WorkOrderDialog open={open} onClose={close} workOrder={w} mode={dialog.kind} />}
      {(dialog.kind === 'production' || dialog.kind === 'inspection') && <RecordDialog open={open} onClose={close} workOrder={w} kind={dialog.kind} />}
      {dialog.kind === 'reason' && <ReasonDialog open={open} onClose={close} workOrder={w} step={dialog.step} />}
    </Stack>
  );
}

function useFacts(w: WorkOrder): Fact[] {
  const { t } = useTranslation('work-orders');
  const { day, time, known } = useTexts();
  const none = <Text color="fg.muted">—</Text>;
  const { part, source } = w;
  const file = /^https?:\/\//i.test(part.fileLocation) ? <ExternalLink url={part.fileLocation}>{part.fileLocation}</ExternalLink> : <CopyText value={part.fileLocation} label={t('fileLocation')} />;
  return [
    { label: t('order'), value: <RouteAnchor to={orderPath(w.order)}>{`${orderNo(w.order)} ${w.order.title}`}</RouteAnchor> },
    // A part from part-numbers has a page here, also under an old number.
    { label: t('partNumber'), value: !part.partNumber ? none : source.system === 'part-numbers' ? <RouteAnchor to={`/pn/${encodeURIComponent(part.partNumber)}`}>{part.partNumber}</RouteAnchor> : part.partNumber },
    { label: t('revision'), value: part.revision || none },
    { label: t('material'), value: part.material || none },
    { label: t('fileLocation'), value: part.fileLocation ? file : none },
    { label: t('dueDate'), value: w.dueDate ? day(w.dueDate) : none },
    { label: t('process'), value: w.process?.name ?? none },
    { label: t('stockSpec'), value: w.stockSpec || none },
    { label: t('stockSource'), value: w.stockSource || none },
    { label: t('machine'), value: w.machine || none },
    { label: t('fulfillment.label'), value: known('fulfillment', w.fulfillment) },
    { label: t('assignee'), value: w.assignee ? personName(w.assignee) : t('people.unassigned') },
    { label: t('requester'), value: personName(w.requester) },
    { label: t('createdAt'), value: time(w.createdAt) },
    ...(source.projectKey ? [{ label: t('project'), value: source.projectKey }] : []),
    ...(source.bomReleaseNo ? [{ label: t('bomRelease'), value: `v${source.bomReleaseNo}` }] : []),
  ];
}

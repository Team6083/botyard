import { Alert, Button, Card, Grid, HStack, IconButton, Menu, Portal, Stack, Text } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { FactList, TitleBar, type Fact } from '@team6083/ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { LuArrowLeft, LuEllipsis, LuPencil } from 'react-icons/lu';
import { useParams } from 'react-router';
import { personName } from '../../api/personName';
import { useWorkOrders, type WorkOrder } from '../../api/work-orders/client';
import { LinkedText } from '../../components/LinkedText';
import { pageState } from '../../components/PageStates';
import { RouteAnchor, RouteButton } from '../../components/RouteLinks';
import { FileLocation } from './FileLocation';
import { WorkOrderHistory } from './History';
import { NeedsMaker } from './NeedsMaker';
import { orderNo, orderPath, outsourceJobNo, outsourceJobPath, workOrderNo, workOrdersPath } from './paths';
import { ProgressCard } from './ProgressCard';
import { workOrderQuery, type ReasonStep } from './queries';
import { Records } from './Records';
import { actionsFor, editableFields, lacksRole } from './rules';
import { StatusBadges } from './StatusBadges';
import { useTexts } from './texts';
import { useViewer } from './useWorkshops';
import { useWorkOrderDialogs, type WorkOrderDialogKind } from './useWorkOrderDialogs';

export function WorkOrderPage() {
  const { id = '' } = useParams();
  const query = useQuery(workOrderQuery(useWorkOrders(), id));
  const wait = pageState(query);
  if (wait || !query.data) return wait;
  // A dialog left open must not carry over to another work order.
  return <Details key={query.data.id} workOrder={query.data} />;
}

/** The steps in the menu, the ones in sight being those that move the work on. */
const MENU: ReasonStep[] = ['return', 'closeShort', 'reopen', 'cancel'];

function Details({ workOrder: w }: { workOrder: WorkOrder }) {
  const { t } = useTranslation('work-orders');
  const viewer = useViewer()(w);
  const actions = actionsFor(w, viewer);
  const { show: showFor, onStep, pending, dialogs } = useWorkOrderDialogs([w]);
  const show = (dialog: WorkOrderDialogKind) => showFor(w, dialog);
  const editable = editableFields(w, viewer);
  const menu = MENU.filter((a) => actions.includes(a));
  return (
    <Stack gap="6">
      <TitleBar
        level={1}
        start={<RouteButton to={workOrdersPath} variant="ghost" px="2" aria-label={t('backToWorkOrders')}><LuArrowLeft /></RouteButton>}
        title={`${workOrderNo(w)} ${w.part.name}`}
        after={<StatusBadges workOrder={w} />}
        end={
          <HStack>
            {editable.length > 0 && (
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
      {lacksRole(w, viewer) && <NeedsMaker />}
      {w.status === 'accepted' && (w.fulfillment === 'in_house' || w.outsourceJob) && !w.process && (
        <Alert.Root alignItems="center" status="warning">
          <Alert.Indicator />
          <Alert.Content><Alert.Description>{t('needsProcess')}</Alert.Description></Alert.Content>
          {editable.includes('making') && <Button size="sm" variant="outline" onClick={() => show({ kind: 'edit' })}>{t('chooseProcess')}</Button>}
        </Alert.Root>
      )}
      {w.status === 'accepted' && w.fulfillment === 'outsourced' && (
        <Alert.Root status="info">
          <Alert.Indicator />
          <Alert.Description>{w.outsourceJob ? t('outsource.startsWithJob', { job: outsourceJobNo(w.outsourceJob) }) : t('errors.outsource_job_required')}</Alert.Description>
        </Alert.Root>
      )}
      <ProgressCard workOrder={w} actions={actions} pending={pending !== undefined} onStep={(name) => onStep(w, name)} />
      <Grid templateColumns={{ base: 'minmax(0, 1fr)', lg: 'minmax(0, 2fr) minmax(0, 1fr)' }} gap="6" alignItems="start">
        <Stack gap="6">
          <Facts workOrder={w} />
          <Records workOrder={w} onVoid={(record) => show({ kind: 'reason', step: { void: record } })} />
        </Stack>
        <WorkOrderHistory workOrder={w} />
      </Grid>
      {dialogs}
    </Stack>
  );
}

/** What is known about the work order, by what it is about. What was not filled in is left out. */
function Facts({ workOrder: w }: { workOrder: WorkOrder }) {
  const { t } = useTranslation('work-orders');
  const { day, time, known } = useTexts();
  const { part, source, outsourceJob: job } = w;
  const fact = (label: string, value: ReactNode): Fact[] => (value ? [{ label, value }] : []);
  const groups = [
    {
      key: 'making',
      items: [
        ...fact(t('dueDate'), w.dueDate && day(w.dueDate)),
        ...fact(t('process'), w.process?.name ?? <Text color="fg.muted">{t('noProcess')}</Text>),
        ...fact(t('assignee'), w.assignee ? personName(w.assignee) : <Text color="fg.muted">{t('people.unassigned')}</Text>),
        ...fact(t('stockSpec'), w.stockSpec),
        ...fact(t('stockSource'), w.stockSource),
        ...fact(t('machine'), w.machine),
        ...fact(t('fulfillment.label'), known('fulfillment', w.fulfillment)),
        ...fact(t('outsource.job'), job && <Text as="span"><RouteAnchor to={outsourceJobPath(job)}>{`${outsourceJobNo(job)} ${job.vendorName}`}</RouteAnchor>{` · ${known('stage', job.stage)}`}</Text>),
      ],
    },
    {
      key: 'part',
      items: [
        ...fact(t('fileLocation'), part.fileLocation && <FileLocation value={part.fileLocation} />),
        // A part from part-numbers has a page here, also under an old number.
        ...fact(t('partNumber'), part.partNumber && source.system === 'part-numbers' ? <RouteAnchor to={`/pn/${encodeURIComponent(part.partNumber)}`}>{part.partNumber}</RouteAnchor> : part.partNumber),
        ...fact(t('revision'), part.revision),
        ...fact(t('material'), part.material),
      ],
    },
    {
      key: 'order',
      items: [
        ...fact(t('order'), <RouteAnchor to={orderPath(w.order)}>{`${orderNo(w.order)} ${w.order.title}`}</RouteAnchor>),
        ...fact(t('requester'), personName(w.requester)),
        ...fact(t('createdAt'), time(w.createdAt)),
        ...fact(t('project'), source.projectKey),
        ...fact(t('bomRelease'), source.bomReleaseNo && `v${source.bomReleaseNo}`),
      ],
    },
  ] as const;
  return (
    <Card.Root>
      <Card.Body>
        <Stack gap="6">
          {w.note && (
            <Stack gap="1">
              <Text textStyle="sm" color="fg.muted">{t('note')}</Text>
              <LinkedText>{w.note}</LinkedText>
            </Stack>
          )}
          {groups.map(({ key, items }) => items.length > 0 && (
            <Stack key={key} gap="3" as="section">
              <TitleBar level={3} title={t(`facts.${key}`)} />
              <FactList minChildWidth={{ base: '8rem', md: '11rem' }} items={[...items]} />
            </Stack>
          ))}
        </Stack>
      </Card.Body>
    </Card.Root>
  );
}

import { Button, Flex, Stack, Text, Timeline } from '@chakra-ui/react';
import { useInfiniteQuery, useQueries, useQuery, type InfiniteData, type UseInfiniteQueryResult } from '@tanstack/react-query';
import { TitleBar } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import { useWorkOrders, type Actor, type OutsourceJob, type OutsourceJobEvent, type WorkOrder, type WorkOrderEvent } from '../../api/work-orders/client';
import { personName } from '../../api/personName';
import { pageState } from '../../components/PageStates';
import { outsourceJobEventsQuery, outsourceJobQuery } from './outsource/queries';
import { outsourceJobNo, workOrderNo } from './paths';
import { eventsQuery, processesQuery, workOrderQuery } from './queries';
import { useTexts } from './texts';

type Event = WorkOrderEvent | OutsourceJobEvent;
type Change = Event['changes'][number];

const people = (...actors: (Actor | null)[]) => actors.filter((a) => a !== null);
const workOrderName = (w: WorkOrder) => `${workOrderNo(w)} ${w.part.name}`;

/** Everything that happened to a work order, newest first. */
export function WorkOrderHistory({ workOrder: w }: { workOrder: WorkOrder }) {
  return <History events={useInfiniteQuery(eventsQuery(useWorkOrders(), w.id))} actions="event" workshop={w.workshop} people={people(w.requester, w.assignee)} workOrders={[w]} />;
}

/** The same of an outsource job. */
export function OutsourceJobHistory({ job }: { job: OutsourceJob }) {
  return <History events={useInfiniteQuery(outsourceJobEventsQuery(useWorkOrders(), job.id))} actions="jobEvent" workshop={job.workshop} people={people(job.createdBy, job.assignee)} workOrders={job.workOrders} />;
}

interface Props {
  events: UseInfiniteQueryResult<InfiniteData<{ items: Event[] }>>;
  /** The texts of what was done. */
  actions: 'event' | 'jobEvent';
  workshop: string;
  /** People and work orders known besides those the history itself names. */
  people: Actor[];
  workOrders: WorkOrder[];
}

/** So many work orders are named in one entry; the others are counted. */
const NAMED = 10;
const membersOf = (e: Event, side: 'from' | 'to') => e.changes.flatMap((c) => (c.field === 'workOrderIds' && typeof c[side] === 'string' ? [c[side]] : []));

function History({ events, actions, workshop, people, workOrders }: Props) {
  const { t } = useTranslation('work-orders');
  const { known, day, time, list } = useTexts();
  const processes = useQuery(processesQuery(useWorkOrders(), workshop));
  const all = events.data?.pages.flatMap((p) => p.items) ?? [];
  // The history names people and processes by id. Whoever is not known from this page stays unnamed.
  const persons = new Map<string, Actor>([...all.map((e) => e.actor), ...people].map((a) => [a.id, a]));
  const names = useNames(all, workOrders);

  const show = (field: string, value: unknown): string => {
    if (value === null || value === undefined || value === '') return t('none');
    if (typeof value === 'boolean') return t(value ? 'yes' : 'no');
    const text = typeof value === 'object' ? JSON.stringify(value) : String(value);
    switch (field) {
      case 'status':
      case 'stage':
      case 'priority':
      case 'fulfillment':
      case 'kind':
        return known(field, text);
      case 'dueDate':
      case 'expectedAt':
        return day(text);
      case 'assigneeId': {
        const person = persons.get(text);
        return person ? personName(person) : t('someone');
      }
      case 'processId':
        return processes.data?.find((p) => p.id === text)?.name ?? workOrders.find((w) => w.process?.id === text)?.process?.name ?? t('unknownProcess');
      case 'outsourceJobId':
        return names.get(text) ?? t('outsource.unknownJob');
      default:
        return text;
    }
  };
  const changeText = ({ field, from, to }: Change) => {
    if (field === 'kind') return show(field, to);
    const hadValue = from !== null && from !== undefined && from !== '';
    return t(hadValue ? 'changedFrom' : 'changedTo', { field: known('field', field), from: show(field, from), to: show(field, to) });
  };
  const members = (e: Event, side: 'from' | 'to') => {
    const ids = membersOf(e, side);
    const named = ids.slice(0, NAMED).flatMap((id) => names.get(id) ?? []);
    const others = ids.length - named.length;
    return ids.length === 0 ? [] : [t(side === 'to' ? 'outsource.added' : 'outsource.removed', { workOrders: list([...named, ...(others > 0 ? [t('outsource.others', { count: others })] : [])]) })];
  };
  const saysSomething = (e: Event) => ({ field, from, to }: Change) => {
    // The internal id of a stock part says nothing; its name is a change of its own. Work orders are listed apart.
    if (field === 'stockPartId' || field === 'workOrderIds') return false;
    // The name of a step the app knows tells the status already.
    if (field === 'status') return e.action === 'update' || known(actions, e.action) === e.action;
    return !(e.objectType === 'work_order_record' && !from && !to);
  };
  const lines = (e: Event) => [...e.changes.filter(saysSomething(e)).map(changeText), ...members(e, 'to'), ...members(e, 'from')];

  return (
    <Stack gap="3" as="section">
      <TitleBar title={t('history')} />
      {pageState(events) ?? (
        <Timeline.Root size="sm" aria-label={t('history')}>
          {all.map((e) => (
            <Timeline.Item key={e.id}>
              <Timeline.Connector>
                <Timeline.Separator />
                <Timeline.Indicator />
              </Timeline.Connector>
              <Timeline.Content>
                <Timeline.Title>{known(actions, e.action)}</Timeline.Title>
                <Timeline.Description>{t(e.automatic ? 'automaticAt' : 'byAt', { name: personName(e.actor), time: time(e.at) })}</Timeline.Description>
                <Flex wrap="wrap" columnGap="4">
                  {lines(e).map((line, i) => <Text key={i} textStyle="sm" overflowWrap="anywhere">{line}</Text>)}
                </Flex>
                {e.reason && <Text textStyle="sm" whiteSpace="pre-wrap" overflowWrap="anywhere">{t('reasonIs', { reason: e.reason })}</Text>}
              </Timeline.Content>
            </Timeline.Item>
          ))}
        </Timeline.Root>
      )}
      {events.hasNextPage && <Button size="sm" variant="outline" alignSelf="start" loading={events.isFetchingNextPage} onClick={() => void events.fetchNextPage()}>{t('older')}</Button>}
    </Stack>
  );
}

/** The work orders and outsource jobs the changes name, by id. Those that are not known yet are read one by one. */
function useNames(events: Event[], workOrders: WorkOrder[]): Map<string, string> {
  const api = useWorkOrders();
  const names = new Map<string, string>();
  for (const w of workOrders) {
    names.set(w.id, workOrderName(w));
    if (w.outsourceJob) names.set(w.outsourceJob.id, outsourceJobNo(w.outsourceJob));
  }
  const unknown = (ids: unknown[]) => [...new Set(ids)].filter((id) => typeof id === 'string').filter((id) => !names.has(id));
  const others = unknown(events.flatMap((e) => [...membersOf(e, 'to').slice(0, NAMED), ...membersOf(e, 'from').slice(0, NAMED)]));
  const jobs = unknown(events.flatMap((e) => e.changes.filter((c) => c.field === 'outsourceJobId').flatMap((c) => [c.from, c.to])));
  for (const { data } of useQueries({ queries: others.map((id) => workOrderQuery(api, id)) })) if (data) names.set(data.id, workOrderName(data));
  for (const { data } of useQueries({ queries: jobs.map((id) => outsourceJobQuery(api, id)) })) if (data) names.set(data.id, outsourceJobNo(data));
  return names;
}

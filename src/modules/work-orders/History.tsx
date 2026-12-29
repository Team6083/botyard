import { Button, Stack, Text, Timeline } from '@chakra-ui/react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { TitleBar } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import { useWorkOrders, type Actor, type WorkOrder, type WorkOrderEvent } from '../../api/work-orders/client';
import { personName } from '../../api/personName';
import { pageState } from '../../components/PageStates';
import { eventsQuery, processesQuery } from './queries';
import { useTexts } from './texts';

/** Everything that happened to a work order, newest first. */
export function History({ workOrder }: { workOrder: WorkOrder }) {
  const { t } = useTranslation('work-orders');
  const { known, day, time } = useTexts();
  const api = useWorkOrders();
  const events = useInfiniteQuery(eventsQuery(api, workOrder.id));
  const processes = useQuery(processesQuery(api, workOrder.workshop));
  const all = events.data?.pages.flatMap((p) => p.items) ?? [];
  // The history names people and processes by id. Whoever is not known from this work order stays unnamed.
  const people = new Map<string, Actor>([...all.map((e) => e.actor), workOrder.requester, ...(workOrder.assignee ? [workOrder.assignee] : [])].map((a) => [a.id, a]));

  const show = (field: string, value: unknown): string => {
    if (value === null || value === undefined || value === '') return t('none');
    if (typeof value === 'boolean') return t(value ? 'yes' : 'no');
    const text = typeof value === 'object' ? JSON.stringify(value) : String(value);
    switch (field) {
      case 'status':
      case 'priority':
      case 'fulfillment':
      case 'kind':
        return known(field, text);
      case 'dueDate':
        return day(text);
      case 'assigneeId': {
        const person = people.get(text);
        return person ? personName(person) : t('someone');
      }
      case 'processId':
        return processes.data?.find((p) => p.id === text)?.name ?? workOrder.process?.name ?? t('unknownProcess');
      default:
        return text;
    }
  };
  const changeText = ({ field, from, to }: WorkOrderEvent['changes'][number]) => {
    const hadValue = from !== null && from !== undefined && from !== '';
    return t(hadValue ? 'changedFrom' : 'changedTo', { field: known('field', field), from: show(field, from), to: show(field, to) });
  };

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
                <Timeline.Title>{known('event', e.action)}</Timeline.Title>
                <Timeline.Description>{t(e.automatic ? 'automaticAt' : 'byAt', { name: personName(e.actor), time: time(e.at) })}</Timeline.Description>
                {/* The internal id of a stock part says nothing; its name is a change of its own. */}
                {e.changes.filter((c) => c.field !== 'stockPartId').map((c) => <Text key={c.field} textStyle="sm" overflowWrap="anywhere">{changeText(c)}</Text>)}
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

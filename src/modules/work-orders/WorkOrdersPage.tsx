import { Flex, Stack, Switch } from '@chakra-ui/react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { EmptyState, FilterBar } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import { LuClipboardList } from 'react-icons/lu';
import { useSearchParams } from 'react-router';
import { useWorkOrders } from '../../api/work-orders/client';
import { pageState } from '../../components/PageStates';
import { SelectField } from '../../components/ui/select';
import { filterQuery, PEOPLE, PRIORITIES, readFilters, STATUSES, type Filters } from './filters';
import { processesQuery, workOrdersQuery } from './queries';
import { useTexts } from './texts';
import { useCursorPages } from './useCursorPages';
import { useWorkshops } from './useWorkshops';
import { WorkOrderTable } from './WorkOrderTable';

/** Every work order; the filters are in the address. */
export function WorkOrdersPage() {
  const { t } = useTranslation('work-orders');
  const { known } = useTexts();
  const { workshops } = useWorkshops();
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const processes = useQuery({ ...processesQuery(useWorkOrders(), workshops[0]?.key ?? ''), enabled: workshops.length > 0 });
  const change = (changes: Record<string, string | undefined>) =>
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );
  return (
    <Stack gap="4">
      <Flex gap="3" align="flex-start" wrap="wrap">
        {/* Always in sight, as it hides finished work unless told otherwise. */}
        <SelectField
          aria-label={t('status.label')}
          size="sm"
          w="48"
          value={filters.status}
          onChange={(v) => change({ status: v === 'open' ? undefined : v })}
          options={[{ value: 'open', label: t('open') }, { value: 'all', label: t('all') }, ...STATUSES.map((s) => ({ value: s, label: known('status', s) }))]}
        />
        <FilterBar
          flex="1"
          activeCount={[filters.people, filters.priority, filters.process, filters.overdue].filter(Boolean).length}
          onClear={() => change({ people: undefined, priority: undefined, process: undefined, overdue: undefined })}
        >
          <SelectField label={t('people.label')} value={filters.people} placeholder={t('any')} onChange={(v) => change({ people: v })} options={PEOPLE.map((p) => ({ value: p, label: t(`people.${p}`) }))} />
          <SelectField label={t('priority.label')} value={filters.priority} placeholder={t('any')} onChange={(v) => change({ priority: v })} options={PRIORITIES.map((p) => ({ value: p, label: known('priority', p) }))} />
          <SelectField
            label={t('process')}
            value={filters.process}
            placeholder={t('any')}
            onChange={(v) => change({ process: v })}
            options={[{ value: 'none', label: t('noProcess') }, ...(processes.data ?? []).map((p) => ({ value: p.id, label: p.status === 'active' ? p.name : t('retiredProcess', { name: p.name }) }))]}
          />
          <Switch.Root checked={filters.overdue} onCheckedChange={(e) => change({ overdue: e.checked ? 'true' : undefined })}>
            <Switch.HiddenInput />
            <Switch.Control />
            <Switch.Label>{t('onlyOverdue')}</Switch.Label>
          </Switch.Root>
        </FilterBar>
      </Flex>
      {/* Other filters start on the first page again. */}
      <List key={JSON.stringify(filters)} filters={filters} onSort={(sort) => change({ sort })} />
    </Stack>
  );
}

function List({ filters, onSort }: { filters: Filters; onSort: (sort: 'due' | undefined) => void }) {
  const { t } = useTranslation('work-orders');
  const { cursor, pagination } = useCursorPages();
  const page = useQuery({ ...workOrdersQuery(useWorkOrders(), filterQuery(filters), cursor), placeholderData: keepPreviousData });
  const wait = pageState(page);
  if (wait || !page.data) return wait;
  return (
    <WorkOrderTable
      workOrders={page.data.items}
      empty={<EmptyState icon={<LuClipboardList />} title={t('noWorkOrders')} />}
      sort={{ manual: true, by: filters.sort ? { key: 'due', direction: 'asc' } : null, onChange: (by) => onSort(by ? 'due' : undefined) }}
      pagination={pagination(page.data.nextCursor, page.isPlaceholderData)}
    />
  );
}

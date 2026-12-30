import { Flex, HStack, Stack, Text } from '@chakra-ui/react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { DataTable, EmptyState, FilterBar, type DataColumn } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import { LuPlus, LuTruck } from 'react-icons/lu';
import { useNavigate } from 'react-router';
import { useWorkOrders, type OutsourceJobSummary } from '../../../api/work-orders/client';
import { personName } from '../../../api/personName';
import { pageState } from '../../../components/PageStates';
import { RouteAnchor, RouteButton } from '../../../components/RouteLinks';
import { SelectField } from '../../../components/ui/select';
import { jobFilterQuery, readJobFilters, STAGES, type JobFilters } from '../filters';
import { FilterSwitch } from '../FilterSwitch';
import { newOutsourceJobPath, outsourceJobNo, outsourceJobPath } from '../paths';
import { useTexts } from '../texts';
import { useAddressFilters } from '../useAddressFilters';
import { useCursorPages } from '../useCursorPages';
import { useWorkshops } from '../useWorkshops';
import { JobBadges } from './JobBadges';
import { outsourceJobsQuery } from './queries';

/** The batches of work orders given to vendors; the filters are in the address. */
export function OutsourceJobsPage() {
  const { t } = useTranslation('work-orders');
  const { known } = useTexts();
  const { workshops } = useWorkshops();
  const { filters, change } = useAddressFilters(readJobFilters);
  const on = (value: boolean) => (value ? 'true' : undefined);
  return (
    <Stack gap="4">
      <Flex gap="3" align="flex-start" wrap="wrap">
        {/* Always in sight, as it hides finished jobs unless told otherwise. */}
        <SelectField
          aria-label={t('outsource.stage')}
          size="sm"
          w="48"
          value={filters.stage}
          onChange={(v) => change({ stage: v === 'open' ? undefined : v })}
          options={[{ value: 'open', label: t('open') }, { value: 'all', label: t('all') }, ...STAGES.map((s) => ({ value: s, label: known('stage', s) }))]}
        />
        <FilterBar
          flex="1"
          activeCount={Number(filters.mine) + Number(filters.overdue)}
          onClear={() => change({ mine: undefined, overdue: undefined })}
          actions={workshops.some((w) => w.myScopes.includes('work_orders:manage')) && (
            <RouteButton to={newOutsourceJobPath} variant="outline">
              <LuPlus />
              {t('outsource.new')}
            </RouteButton>
          )}
        >
          <FilterSwitch label={t('people.assigned')} checked={filters.mine} onChange={(v) => change({ mine: on(v) })} />
          <FilterSwitch label={t('onlyOverdue')} checked={filters.overdue} onChange={(v) => change({ overdue: on(v) })} />
        </FilterBar>
      </Flex>
      {/* Other filters start on the first page again. */}
      <List key={JSON.stringify(filters)} filters={filters} onSort={(sort) => change({ sort })} />
    </Stack>
  );
}

function List({ filters, onSort }: { filters: JobFilters; onSort: (sort: 'expected' | undefined) => void }) {
  const { t } = useTranslation('work-orders');
  const { day } = useTexts();
  const navigate = useNavigate();
  const { cursor, pagination } = useCursorPages();
  const page = useQuery({ ...outsourceJobsQuery(useWorkOrders(), jobFilterQuery(filters), cursor), placeholderData: keepPreviousData });
  const wait = pageState(page);
  if (wait || !page.data) return wait;
  const columns: DataColumn<OutsourceJobSummary>[] = [
    { key: 'job', header: t('outsource.job'), priority: 'primary', cell: (j) => <RouteAnchor to={outsourceJobPath(j)}>{`${outsourceJobNo(j)} ${j.vendor.name}`}</RouteAnchor> },
    { key: 'stage', header: t('outsource.stage'), cell: (j) => <HStack wrap="wrap" gap="1"><JobBadges job={j} /></HStack> },
    {
      key: 'progress',
      header: t('progress'),
      cell: ({ progress: p }) => (
        <Stack gap="0">
          {t('progressOf', { ...p })}
          {p.remaining > 0 && <Text textStyle="xs" color="fg.muted">{`${t('counts.remaining')} ${p.remaining}`}</Text>}
        </Stack>
      ),
    },
    { key: 'expected', header: t('outsource.expectedAt'), sortDirections: ['asc'], cell: (j) => j.expectedAt && day(j.expectedAt) },
    { key: 'assignee', header: t('assignee'), priority: 'secondary', cell: (j) => j.assignee && personName(j.assignee) },
  ];
  return (
    <DataTable
      aria-label={t('outsource.jobs')}
      rows={page.data.items}
      columns={columns}
      getRowId={(j) => j.id}
      emptyCell="—"
      empty={<EmptyState icon={<LuTruck />} title={t('outsource.noJobs')} />}
      sort={{ manual: true, by: filters.sort ? { key: 'expected', direction: 'asc' } : null, onChange: (by) => onSort(by ? 'expected' : undefined) }}
      onRowClick={(j, e) => {
        if (!e.metaKey && !e.ctrlKey) void navigate(outsourceJobPath(j));
      }}
      pagination={pagination(page.data.nextCursor, page.isPlaceholderData)}
    />
  );
}

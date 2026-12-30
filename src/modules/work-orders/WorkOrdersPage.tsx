import { Alert, Badge, Flex, HStack, Stack } from '@chakra-ui/react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { EmptyState, FilterBar, GroupByMenu } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import { LuClipboardList } from 'react-icons/lu';
import { Navigate, useSearchParams } from 'react-router';
import { personName } from '../../api/personName';
import { useWorkOrders, type Scope, type WorkOrder, type WorkOrderFilters } from '../../api/work-orders/client';
import { PageSkeleton, pageState } from '../../components/PageStates';
import { RouteAnchor, RouteButton } from '../../components/RouteLinks';
import { SelectField } from '../../components/ui/select';
import { filterQuery, FULFILLMENTS, oneOf, PEOPLE, PLAN_GROUPS, PRIORITIES, readFilters, readView, STATUSES, VIEW_FILTERS, VIEWS, type Filters, type View } from './filters';
import { FilterSwitch } from './FilterSwitch';
import { NeedsMaker } from './NeedsMaker';
import { orderNo, orderPath, viewPath } from './paths';
import { groupsQuery, inProgressQuery, processesQuery, viewQuery, workOrdersQuery } from './queries';
import { lacksRole, toInspect } from './rules';
import { useTexts } from './texts';
import { useAddressFilters } from './useAddressFilters';
import { useCursorPages } from './useCursorPages';
import { useViewer, useWorkshops } from './useWorkshops';
import { WorkBoard } from './WorkBoard';
import { WorkOrderTable } from './WorkOrderTable';

/** Work orders by what the user has to do with them. Without a view in the address it opens the first one with work in it. */
export function WorkOrdersPage() {
  const { t } = useTranslation('work-orders');
  const [params] = useSearchParams();
  const api = useWorkOrders();
  const { workshops } = useWorkshops();
  const viewer = useViewer();
  const can = (scope: Scope) => workshops.some((w) => w.myScopes.includes(scope));
  const manages = can('work_orders:manage');
  const inspects = can('work_orders:inspect');
  const chosen = readView(params);
  const mine = useQuery(viewQuery(api, 'mine'));
  const returned = useQuery(viewQuery(api, 'returned'));
  const review = useQuery({ ...viewQuery(api, 'review'), enabled: manages });
  const plan = useQuery({ ...viewQuery(api, 'plan'), enabled: manages });
  const inProgress = useQuery({ ...inProgressQuery(api), enabled: inspects });
  const inspect = inProgress.data && toInspect(inProgress.data, viewer);
  const pages = { mine: mine.data, review: review.data, plan: plan.data, inspect: inspect && { items: inspect, nextCursor: undefined }, returned: returned.data };
  const has = (view: keyof typeof pages) => (pages[view]?.items.length ?? 0) > 0;
  if (!chosen) {
    const waiting = [mine, returned, ...(manages ? [review, plan] : []), ...(inspects ? [inProgress] : [])].some((q) => q.isPending);
    if (waiting) return <PageSkeleton />;
    const first = (['mine', 'returned', 'review', 'inspect', 'plan'] as const).find(has);
    return <Navigate to={viewPath(first ?? 'all')} replace />;
  }
  const count = (view: keyof typeof pages) => {
    const page = pages[view];
    return page && (page.nextCursor ? `${page.items.length}+` : String(page.items.length));
  };
  // Returned work is rare, so its tab comes and goes.
  const offered: Record<View, boolean> = { mine: true, review: manages, plan: manages, inspect: inspects, returned: has('returned'), all: true };
  const views = VIEWS.filter((v) => v === chosen || offered[v]);
  // The user's own work is in the list already.
  const othersToInspect = inspect?.filter((w) => w.assignee?.id !== viewer(w).sub).length ?? 0;
  return (
    <Stack gap="4">
      <HStack as="nav" aria-label={t('views.label')} wrap="wrap" gap="2">
        {views.map((v) => (
          <RouteButton key={v} to={viewPath(v)} variant={v === chosen ? 'subtle' : 'ghost'} aria-current={v === chosen ? 'page' : undefined}>
            {t(`views.${v}`)}
            {v !== 'all' && count(v) !== undefined && <Badge variant={count(v) === '0' ? 'subtle' : 'solid'} colorPalette={count(v) === '0' ? undefined : 'blue'}>{count(v)}</Badge>}
          </RouteButton>
        ))}
      </HStack>
      {chosen === 'mine' && has('review') && <Waiting text={t('reviewWaiting', { count: count('review') })} to="review" action={t('goReview')} />}
      {chosen === 'mine' && othersToInspect > 0 && <Waiting text={t('inspectWaiting', { count: othersToInspect })} to="inspect" action={t('goInspect')} />}
      {chosen === 'all' ? <AllWorkOrders /> : <ViewList key={chosen} view={chosen} />}
    </Stack>
  );
}

/** Other work that waits for the user, above their own. */
function Waiting({ text, to, action }: { text: string; to: View; action: string }) {
  return (
    <Alert.Root status="info" alignItems="center">
      <Alert.Indicator />
      <Alert.Content><Alert.Description>{text}</Alert.Description></Alert.Content>
      <RouteButton to={viewPath(to)} size="sm" variant="outline">{action}</RouteButton>
    </Alert.Root>
  );
}

const COLUMNS = {
  mine: ['status', 'left', 'due', 'making'],
  review: ['quantity', 'due', 'making'],
  plan: ['quantity', 'due', 'making', 'assignee'],
  returned: ['quantity', 'due', 'making'],
} as const;

function ViewList({ view }: { view: Exclude<View, 'all'> }) {
  if (view === 'inspect') return <InspectList />;
  return view === 'plan' ? <PlanList /> : <ViewRows view={view} filters={VIEW_FILTERS[view]} />;
}

/** Work with parts to inspect, whoever makes it. */
function InspectList() {
  const { t } = useTranslation('work-orders');
  const viewer = useViewer();
  const inProgress = useQuery(inProgressQuery(useWorkOrders()));
  const wait = pageState(inProgress);
  if (wait || !inProgress.data) return wait;
  return <WorkBoard workOrders={toInspect(inProgress.data, viewer)} columns={['awaiting', 'due', 'making', 'assignee']} empty={<EmptyState icon={<LuClipboardList />} title={t('emptyView.inspect')} />} />;
}

/** Accepted work that nobody has yet, or all of it that was not started. */
function PlanList() {
  const { t } = useTranslation('work-orders');
  const { filters: { group, assigned, process, stock }, change } = useAddressFilters((params) => ({
    group: oneOf(PLAN_GROUPS, params.get('group')),
    assigned: params.get('assigned') === 'true',
    process: params.get('process') ?? '',
    stock: params.get('stock') ?? '',
  }));
  const base: WorkOrderFilters = assigned ? { ...VIEW_FILTERS.plan, assignee: undefined } : VIEW_FILTERS.plan;
  const groups = useQuery(groupsQuery(useWorkOrders(), base));
  const together = (groups.data ?? []).map((g) => ({
    value: `${g.process?.id ?? 'none'} ${g.stockKey || 'none'}`,
    label: t('groupCount', { name: `${g.process?.name ?? t('noProcess')} · ${g.stockSpec || t('noStock')}`, count: g.workOrderCount }),
  }));
  const chosen = `${process} ${stock}`;
  // Once all of a group is arranged it is gone, and the rest is shown again.
  const narrowed = process !== '' && stock !== '' && (!groups.data || together.some((g) => g.value === chosen));
  return (
    <>
      <HStack wrap="wrap" gap="3" align="flex-end">
        <SelectField
          label={t('planShow.label')}
          size="sm"
          w="56"
          value={assigned ? 'all' : 'unassigned'}
          onChange={(v) => change({ assigned: v === 'all' ? 'true' : undefined })}
          options={[{ value: 'unassigned', label: t('planShow.unassigned') }, { value: 'all', label: t('planShow.all') }]}
        />
        <SelectField
          label={t('together')}
          size="sm"
          w="72"
          value={narrowed ? chosen : ''}
          placeholder={t('any')}
          onChange={(v) => {
            const [processId, ...stockKey] = v.split(' ');
            change({ process: processId, stock: stockKey.join(' ') });
          }}
          options={together}
        />
        <GroupByMenu options={PLAN_GROUPS.map((g) => ({ value: g, label: t(`groups.${g}`) }))} value={group ?? null} onChange={(g) => change({ group: g ?? undefined })} />
      </HStack>
      {/* Other filters start on the first page again. */}
      <ViewRows key={`${assigned} ${narrowed && chosen}`} view="plan" filters={narrowed ? { ...base, processId: process, stockKey: stock } : base} group={group} />
    </>
  );
}

function ViewRows({ view, filters, group }: { view: keyof typeof VIEW_FILTERS; filters: WorkOrderFilters; group?: (typeof PLAN_GROUPS)[number] }) {
  const { t } = useTranslation('work-orders');
  const { cursor, pagination } = useCursorPages();
  const page = useQuery({ ...workOrdersQuery(useWorkOrders(), filters, cursor), placeholderData: keepPreviousData });
  const viewer = useViewer();
  const groupers: Record<(typeof PLAN_GROUPS)[number], (w: WorkOrder) => string> = {
    process: (w) => w.process?.name ?? t('noProcess'),
    stock: (w) => w.stockSpec || t('noStock'),
    machine: (w) => w.machine || t('noMachine'),
    assignee: (w) => (w.assignee ? personName(w.assignee) : t('people.unassigned')),
  };
  const wait = pageState(page);
  if (wait || !page.data) return wait;
  return (
    <>
      {view === 'mine' && page.data.items.some((w) => lacksRole(w, viewer(w))) && <NeedsMaker />}
      <WorkBoard
        // Picks do not carry over to another page.
        key={cursor}
        workOrders={page.data.items}
        columns={[...COLUMNS[view]]}
        details={view === 'review' || view === 'returned'}
        arranging={view === 'plan'}
        empty={<EmptyState icon={<LuClipboardList />} title={t(`emptyView.${view}`)} />}
        pagination={pagination(page.data.nextCursor, page.isPlaceholderData)}
        // Work that was ordered together is judged together.
        groupBy={view === 'review' ? (w) => w.order.id : group && groupers[group]}
        groupLabel={view === 'review' ? (_, [w]) => w && <OrderLabel workOrder={w} /> : (key, rows) => t('groupCount', { name: key, count: rows.length })}
      />
    </>
  );
}

function OrderLabel({ workOrder: w }: { workOrder: WorkOrder }) {
  const { t } = useTranslation('work-orders');
  return (
    <>
      <RouteAnchor to={orderPath(w.order)}>{`${orderNo(w.order)} ${w.order.title}`}</RouteAnchor>
      {` · ${t('orderedBy', { name: personName(w.requester) })}`}
    </>
  );
}

/** Every work order; the filters are in the address. */
function AllWorkOrders() {
  const { t } = useTranslation('work-orders');
  const { known } = useTexts();
  const { workshops } = useWorkshops();
  const { filters, change } = useAddressFilters(readFilters);
  const processes = useQuery({ ...processesQuery(useWorkOrders(), workshops[0]?.key ?? ''), enabled: workshops.length > 0 });
  return (
    <>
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
          activeCount={[filters.people, filters.priority, filters.process, filters.fulfillment, filters.overdue].filter(Boolean).length}
          onClear={() => change({ people: undefined, priority: undefined, process: undefined, fulfillment: undefined, overdue: undefined })}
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
          <SelectField label={t('fulfillment.label')} value={filters.fulfillment} placeholder={t('any')} onChange={(v) => change({ fulfillment: v })} options={FULFILLMENTS.map((f) => ({ value: f, label: known('fulfillment', f) }))} />
          <FilterSwitch label={t('onlyOverdue')} checked={filters.overdue} onChange={(on) => change({ overdue: on ? 'true' : undefined })} />
        </FilterBar>
      </Flex>
      {/* Other filters start on the first page again. */}
      <List key={JSON.stringify(filters)} filters={filters} onSort={(sort) => change({ sort })} />
    </>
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

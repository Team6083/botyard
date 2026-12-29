import { Stack, Switch } from '@chakra-ui/react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { DataTable, EmptyState, FilterBar, type DataColumn } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import { LuClipboardList } from 'react-icons/lu';
import { useNavigate, useSearchParams } from 'react-router';
import { useWorkOrders, type OrderFilters, type OrderSummary } from '../../api/work-orders/client';
import { personName } from '../../api/personName';
import { pageState } from '../../components/PageStates';
import { RouteAnchor } from '../../components/RouteLinks';
import { orderNo, orderPath } from './paths';
import { ordersQuery } from './queries';
import { useTexts } from './texts';
import { useCursorPages } from './useCursorPages';

export function OrdersPage() {
  const { t } = useTranslation('work-orders');
  const [params, setParams] = useSearchParams();
  const mine = params.get('mine') === 'true';
  const open = params.get('open') === 'true';
  const set = (next: { mine: boolean; open: boolean }) =>
    setParams(Object.fromEntries(Object.entries(next).filter(([, on]) => on).map(([key]) => [key, 'true'])), { replace: true });
  const toggle = (label: string, checked: boolean, onChange: (on: boolean) => void) => (
    <Switch.Root checked={checked} onCheckedChange={(e) => onChange(e.checked)}>
      <Switch.HiddenInput />
      <Switch.Control />
      <Switch.Label>{label}</Switch.Label>
    </Switch.Root>
  );
  const filters: OrderFilters = { requester: mine ? 'me' : undefined, open: open ? 'true' : undefined };
  return (
    <Stack gap="4">
      <FilterBar activeCount={Number(mine) + Number(open)} onClear={() => set({ mine: false, open: false })}>
        {toggle(t('onlyMine'), mine, (on) => set({ mine: on, open }))}
        {toggle(t('onlyOpen'), open, (on) => set({ mine, open: on }))}
      </FilterBar>
      <List key={JSON.stringify(filters)} filters={filters} />
    </Stack>
  );
}

function List({ filters }: { filters: OrderFilters }) {
  const { t } = useTranslation('work-orders');
  const { time } = useTexts();
  const navigate = useNavigate();
  const { cursor, pagination } = useCursorPages();
  const page = useQuery({ ...ordersQuery(useWorkOrders(), filters, cursor), placeholderData: keepPreviousData });
  const wait = pageState(page);
  if (wait || !page.data) return wait;
  const columns: DataColumn<OrderSummary>[] = [
    { key: 'title', header: t('order'), priority: 'primary', cell: (o) => <RouteAnchor to={orderPath(o)}>{`${orderNo(o)} ${o.title}`}</RouteAnchor> },
    { key: 'progress', header: t('progress'), cell: (o) => t('progressOf', o.progress) },
    { key: 'project', header: t('project'), priority: 'secondary', cell: (o) => o.source.projectKey },
    { key: 'requester', header: t('requester'), cell: (o) => personName(o.requester) },
    { key: 'createdAt', header: t('createdAt'), cell: (o) => time(o.createdAt) },
  ];
  return (
    <DataTable
      aria-label={t('orders')}
      rows={page.data.items}
      columns={columns}
      getRowId={(o) => o.id}
      emptyCell="—"
      empty={<EmptyState icon={<LuClipboardList />} title={t('noOrders')} />}
      onRowClick={(o, e) => {
        if (!e.metaKey && !e.ctrlKey) void navigate(orderPath(o));
      }}
      pagination={pagination(page.data.nextCursor, page.isPlaceholderData)}
    />
  );
}

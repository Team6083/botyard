import { Alert, HStack, Stack } from '@chakra-ui/react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { DataTable, EmptyState, type DataColumn } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import { LuClipboardList } from 'react-icons/lu';
import { useNavigate } from 'react-router';
import { useWorkOrders, type OrderFilters, type OrderSummary } from '../../api/work-orders/client';
import { personName } from '../../api/personName';
import { pageState } from '../../components/PageStates';
import { RouteAnchor, RouteButton } from '../../components/RouteLinks';
import { SelectField } from '../../components/ui/select';
import { FilterSwitch } from './FilterSwitch';
import { OrderProgress } from './OrderProgress';
import { orderNo, orderPath, viewPath } from './paths';
import { ordersQuery, viewQuery } from './queries';
import { useTexts } from './texts';
import { useAddressFilters } from './useAddressFilters';
import { useCursorPages } from './useCursorPages';

/** Orders with how far they are: unfinished ones unless told otherwise, the user's own or everyone's. */
export function OrdersPage() {
  const { t } = useTranslation('work-orders');
  const { filters: { mine, all }, change } = useAddressFilters((params) => ({ mine: params.get('mine') === 'true', all: params.get('status') === 'all' }));
  const returned = useQuery(viewQuery(useWorkOrders(), 'returned')).data?.items.length ?? 0;
  const filters: OrderFilters = { requester: mine ? 'me' : undefined, open: all ? undefined : 'true' };
  return (
    <Stack gap="4">
      {returned > 0 && (
        <Alert.Root alignItems="center" status="warning">
          <Alert.Indicator />
          <Alert.Content><Alert.Description>{t('returnedToYou', { count: returned })}</Alert.Description></Alert.Content>
          <RouteButton to={viewPath('returned')} variant="outline">{t('views.returned')}</RouteButton>
        </Alert.Root>
      )}
      <HStack wrap="wrap" gap="4">
        <SelectField
          aria-label={t('status.label')}
          size="sm"
          w="40"
          value={all ? 'all' : 'open'}
          onChange={(v) => change({ status: v === 'all' ? 'all' : undefined })}
          options={[{ value: 'open', label: t('open') }, { value: 'all', label: t('all') }]}
        />
        <FilterSwitch label={t('onlyMine')} checked={mine} onChange={(on) => change({ mine: on ? 'true' : undefined })} />
      </HStack>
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
    { key: 'progress', header: t('progress'), width: '14rem', cell: (o) => <OrderProgress order={o} /> },
    { key: 'project', header: t('project'), priority: 'secondary', cell: (o) => o.source.projectKey },
    { key: 'requester', header: t('requester'), cell: (o) => personName(o.requester) },
    { key: 'createdAt', header: t('createdAt'), priority: 'secondary', cell: (o) => time(o.createdAt) },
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

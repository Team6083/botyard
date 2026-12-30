import { Stack } from '@chakra-ui/react';
import { TitleBar } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import { LuPlus } from 'react-icons/lu';
import { Outlet } from 'react-router';
import { LinkTabs } from '../../components/LinkTabs';
import { RouteButton } from '../../components/RouteLinks';
import { newOrderPath, ordersPath, outsourcePath, settingsPath, workOrdersPath } from './paths';
import { useWorkshops } from './useWorkshops';

/** The lists and the settings; a single order or work order has a page of its own. */
export function WorkOrdersLayout() {
  const { t } = useTranslation('work-orders');
  const { workshops } = useWorkshops();
  const can = (scope: (typeof workshops)[number]['myScopes'][number]) => workshops.some((w) => w.myScopes.includes(scope));
  return (
    <Stack gap="6">
      <TitleBar
        level={1}
        title={t('nav')}
        end={can('work_orders:create') && (
          <RouteButton to={newOrderPath}>
            <LuPlus />
            {t('newOrder')}
          </RouteButton>
        )}
      />
      <LinkTabs
        tabs={[
          { to: workOrdersPath, label: t('workOrders'), end: true },
          { to: ordersPath, label: t('orders') },
          { to: outsourcePath, label: t('outsource.jobs') },
          ...(can('workshop:manage_settings') || can('workshop:manage_members') ? [{ to: settingsPath, label: t('settings') }] : []),
        ]}
      />
      <Outlet />
    </Stack>
  );
}

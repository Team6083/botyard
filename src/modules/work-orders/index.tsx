import { LuClipboardList } from 'react-icons/lu';
import type { AppModule } from '../types';
import { NewOrderPage } from './NewOrderPage';
import { OrderPage } from './OrderPage';
import { OrdersPage } from './OrdersPage';
import { newOrderPath, ordersPath, settingsPath, workOrdersPath } from './paths';
import { SettingsPage } from './SettingsPage';
import { WorkOrderPage } from './WorkOrderPage';
import { WorkOrdersGate } from './WorkOrdersGate';
import { WorkOrdersLayout } from './WorkOrdersLayout';
import { WorkOrdersPage } from './WorkOrdersPage';

export const workOrdersModule: AppModule = {
  nav: [{ href: workOrdersPath, label: 'work-orders:nav', icon: <LuClipboardList />, prefixes: [workOrdersPath], needsWorkOrders: true }],
  routes: [
    {
      path: workOrdersPath,
      element: <WorkOrdersGate />,
      children: [
        {
          element: <WorkOrdersLayout />,
          children: [
            { index: true, element: <WorkOrdersPage /> },
            { path: ordersPath, element: <OrdersPage /> },
            { path: settingsPath, element: <SettingsPage /> },
          ],
        },
        { path: newOrderPath, element: <NewOrderPage /> },
        { path: `${ordersPath}/:id`, element: <OrderPage /> },
        { path: ':id', element: <WorkOrderPage /> },
      ],
    },
  ],
};

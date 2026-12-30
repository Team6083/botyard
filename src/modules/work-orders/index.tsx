import { LuClipboardList } from 'react-icons/lu';
import type { AppModule } from '../types';
import { WaitingCount } from './WaitingCount';
import { NewOrderPage } from './NewOrderPage';
import { OrderPage } from './OrderPage';
import { OrdersPage } from './OrdersPage';
import { NewOutsourceJobPage } from './outsource/NewOutsourceJobPage';
import { OutsourceJobPage } from './outsource/OutsourceJobPage';
import { OutsourceJobsPage } from './outsource/OutsourceJobsPage';
import { newOrderPath, newOutsourceJobPath, ordersPath, outsourcePath, settingsPath, workOrdersPath } from './paths';
import { SettingsPage } from './SettingsPage';
import { WorkOrderPage } from './WorkOrderPage';
import { WorkOrdersGate } from './WorkOrdersGate';
import { WorkOrdersLayout } from './WorkOrdersLayout';
import { WorkOrdersPage } from './WorkOrdersPage';

export const workOrdersModule: AppModule = {
  nav: [{ href: workOrdersPath, label: 'work-orders:nav', icon: <LuClipboardList />, badge: <WaitingCount />, prefixes: [workOrdersPath], needsWorkOrders: true }],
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
            { path: outsourcePath, element: <OutsourceJobsPage /> },
            { path: settingsPath, element: <SettingsPage /> },
          ],
        },
        { path: newOrderPath, element: <NewOrderPage /> },
        { path: `${ordersPath}/:id`, element: <OrderPage /> },
        { path: newOutsourceJobPath, element: <NewOutsourceJobPage /> },
        { path: `${outsourcePath}/:id`, element: <OutsourceJobPage /> },
        { path: ':id', element: <WorkOrderPage /> },
      ],
    },
  ],
};

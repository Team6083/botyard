import { test as setup } from '@playwright/test';
import { apiOf, signIn, type ApiItem } from './support/app';
import { WORK_ORDERS_URL } from './support/env';

// One organization with a private and a public project. Editors get in through a group binding, so these tests also
// cover the full-path `groups` claim.
setup('seed projects', async ({ page, request }) => {
  await signIn(page, 'ada');
  const api = await apiOf(page, request);
  await api('POST', '/orgs', { key: 'ab', name: 'Alpha Bots' });
  await api('POST', '/materials', { name: 'Aluminium 6061' });
  await api('POST', '/orgs/ab/projects', { key: '26', name: 'Robot 26' });
  await api('POST', '/orgs/ab/projects', { key: 'demo', name: 'Demo robot', visibility: 'public' });
  await api('POST', '/projects/ab/26/bindings', { subjectType: 'group', subject: '/robotics/mech', roles: ['editor'] });

  const workOrders = await apiOf(page, request, WORK_ORDERS_URL);
  for (const [i, name] of ['Laser cutting', 'CNC milling'].entries()) await workOrders('POST', '/workshops/main/processes', { name, sortOrder: i });

  const { items } = await api<{ items: ApiItem[] }>('GET', '/projects/ab/demo/items');
  if (items.length > 1) return;
  const create = (type: string, parentId: string, name: string) => api<ApiItem>('POST', '/projects/ab/demo/items', { type, parentId, name });
  const drive = await create('assembly', items[0]!.id, 'Drivetrain');
  const gearbox = await create('assembly', drive.id, 'Gearbox');
  await create('part', gearbox.id, 'Gear 20T');
  await create('multibody', drive.id, 'Frame weldment');
  await create('part', drive.id, 'Side plate');
  await create('assembly', items[0]!.id, 'Intake');
});

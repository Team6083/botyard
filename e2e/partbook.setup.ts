import { expect, test as setup } from '@playwright/test';
import { PARTBOOK_URL } from './support/env';

// Fills partbook with one purchased part, as a service account: the app itself never talks to partbook.
setup('seed partbook', async ({ request }) => {
  const login = await request.post('http://localhost:28180/realms/example/protocol/openid-connect/token', {
    form: { grant_type: 'client_credentials', client_id: 'e2e-seed', client_secret: 'e2e-secret' },
  });
  const { access_token } = (await login.json()) as { access_token: string };
  const headers = { Authorization: `Bearer ${access_token}` };
  const { items } = (await (await request.get(`${PARTBOOK_URL}/categories`, { headers })).json()) as { items: unknown[] };
  if (items.length > 0) return;
  const create = async (path: string, data: unknown) => {
    const res = await request.post(`${PARTBOOK_URL}${path}`, { headers, data });
    expect(res.status(), `${path}: ${await res.text()}`).toBe(201);
    return ((await res.json()) as { id: string }).id;
  };
  const hardware = await create('/categories', { name: 'Hardware' });
  const bearings = await create('/categories', { name: 'Bearings', parentId: hardware });
  const part = await create('/parts', { name: 'Ball bearing 608', categoryId: bearings });
  const companyId = await create('/companies', { name: 'Example Bearings', isManufacturer: true });
  await create(`/parts/${part}/manufacturer-parts`, { companyId, mpn: 'EB-608' });
});

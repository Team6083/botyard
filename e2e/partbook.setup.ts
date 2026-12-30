import { expect, test as setup } from '@playwright/test';
import { PARTBOOK_URL } from './support/env';

// Fills partbook with one purchased part and one raw material, as a service account: the app itself never talks to partbook.
setup('seed partbook', async ({ request }) => {
  const login = await request.post('http://localhost:28180/realms/example/protocol/openid-connect/token', {
    form: { grant_type: 'client_credentials', client_id: 'e2e-seed', client_secret: 'e2e-secret' },
  });
  const { access_token } = (await login.json()) as { access_token: string };
  const headers = { Authorization: `Bearer ${access_token}` };
  const { items } = (await (await request.get(`${PARTBOOK_URL}/categories`, { headers })).json()) as { items: unknown[] };
  if (items.length > 0) return;
  const put = async (path: string, version: number, data: unknown) => {
    const res = await request.put(`${PARTBOOK_URL}${path}`, { headers: { ...headers, 'If-Match': `"${version}"` }, data });
    expect(res.status(), `${path}: ${await res.text()}`).toBe(200);
  };
  const create = async (path: string, data: unknown) => {
    const res = await request.post(`${PARTBOOK_URL}${path}`, { headers, data });
    expect(res.status(), `${path}: ${await res.text()}`).toBe(201);
    return ((await res.json()) as { id: string }).id;
  };
  const hardware = await create('/categories', { name: 'Hardware' });
  const bearings = await create('/categories', { name: 'Bearings', parentId: hardware });
  const bore = await create('/parameter-templates', { name: 'Bore', type: 'number', unit: 'mm' });
  await put(`/categories/${bearings}/parameters`, 1, { parameters: [{ templateId: bore, required: false }] });
  const part = await create('/parts', { name: 'Ball bearing 608', categoryId: bearings, parameters: [{ templateId: bore, value: '8', unit: 'mm' }] });
  const raw = await create('/categories', { name: 'Raw material' });
  await create('/parts', { name: 'PC sheet 3 mm', description: 'Clear', categoryId: raw, parameters: [] });
  const companyId = await create('/companies', { name: 'Example Bearings', isManufacturer: true });
  const manufacturerPartId = await create(`/parts/${part}/manufacturer-parts`, { companyId, mpn: 'EB-608' });
  const other = await create('/companies', { name: 'Other Bearings', isManufacturer: true });
  for (const mpn of ['OB-608', 'OB-608-2RS']) await create(`/parts/${part}/manufacturer-parts`, { companyId: other, mpn });
  const shop = await create('/companies', { name: 'Example Shop', isSupplier: true });
  await create(`/parts/${part}/supplier-parts`, { companyId: shop, manufacturerPartId, sku: 'SHOP-1', url: 'https://shop.example.org/1', packQuantity: '10' });
});

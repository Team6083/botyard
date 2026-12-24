import { expect, test, type Page } from '@playwright/test';
import { apiOf, signIn, unique, type Api, type ApiItem } from './support/app';

const dialog = (page: Page) => page.getByRole('dialog');
const row = (page: Page, name: string) => page.getByRole('row').filter({ hasText: name });

/** A project of its own for each test, with a robot > module > wheel tree. */
async function project(page: Page, request: Parameters<typeof apiOf>[1]) {
  await signIn(page, 'ada');
  const api: Api = await apiOf(page, request);
  // Tests run side by side, so the time alone is not unique.
  const key = `b${Date.now().toString(36).slice(-6)}${Math.floor(Math.random() * 1296).toString(36).padStart(2, '0')}`;
  await api('POST', '/orgs/ab/projects', { key, name: unique('BOM robot'), visibility: 'public' });
  const base = `/projects/ab/${key}`;
  const top = (await api<{ items: ApiItem[] }>('GET', `${base}/items`)).items[0]!;
  const add = (type: string, parentId: string, name: string, more = {}) => api<ApiItem>('POST', `${base}/items`, { type, parentId, name, ...more });
  const mod = await add('assembly', top.id, 'Swerve module');
  const wheel = await add('part', mod.id, 'Wheel');
  return { api, base, top, mod, wheel, add };
}

async function addLine(page: Page, kind: string, label: string, search: string, quantity: string) {
  await page.getByRole('button', { name: 'Add line' }).click();
  await dialog(page).getByLabel('What to add').selectOption({ label: kind });
  await dialog(page).getByRole('combobox', { name: label }).fill(search);
  await page.getByRole('option', { name: search }).click();
  await dialog(page).getByLabel('Quantity').fill(quantity);
  await dialog(page).getByRole('button', { name: 'Add' }).click();
  await expect(dialog(page)).toHaveCount(0);
}

const rowAction = async (page: Page, name: string, action: string) => {
  await row(page, name).getByRole('button', { name: /actions/i }).click();
  await page.getByRole('menuitem', { name: action }).click();
};

test('a BOM from the first line to a release', async ({ page, request, browser }) => {
  const { api, base, mod, wheel } = await project(page, request);
  await page.goto(`${base}/bom`);
  await expect(page.getByText('The BOM has no lines yet')).toBeVisible();
  await addLine(page, 'Part or assembly', 'Part or assembly', 'Swerve module', '4');
  await page.getByRole('navigation', { name: 'Assemblies' }).getByRole('link', { name: 'Swerve module' }).click();
  await addLine(page, 'Part or assembly', 'Part or assembly', 'Wheel', '1');
  await addLine(page, 'Partbook part', 'Partbook part', 'Ball bearing 608', '3');
  await expect(row(page, 'Ball bearing 608')).toContainText('Example Bearings EB-608');

  await page.getByRole('tab', { name: 'Custom parts' }).click();
  await page.getByRole('button', { name: 'New custom part' }).click();
  await dialog(page).getByLabel('Name').fill('Mystery bearing');
  await dialog(page).getByRole('button', { name: 'Add' }).click();
  await expect(row(page, 'Mystery bearing')).toBeVisible();
  await page.goto(`${base}/bom?assembly=${mod.code}`);
  await addLine(page, 'Custom part', 'Custom part', 'Mystery bearing', '2');

  // Linking merges the custom part's line into the partbook one: 3 + 2.
  await page.getByRole('tab', { name: 'Custom parts' }).click();
  await rowAction(page, 'Mystery bearing', 'Link to partbook');
  await dialog(page).getByRole('combobox', { name: 'Partbook part' }).fill('608');
  await expect(page.getByRole('option')).toContainText('Hardware / Bearings');
  await page.getByRole('option').click();
  await dialog(page).getByRole('button', { name: 'Link to partbook' }).click();
  await expect(row(page, 'Mystery bearing')).toContainText('Linked to partbook');

  // A rule on the parent category reaches the part: 20 bearings, 10% spares.
  await page.getByRole('tab', { name: 'Spare rules' }).click();
  await page.getByRole('button', { name: 'New rule' }).click();
  await dialog(page).getByLabel('Applies to').selectOption({ label: 'Partbook category' });
  await dialog(page).getByRole('combobox', { name: 'Partbook category' }).fill('Hardware');
  await page.getByRole('option', { name: 'Hardware', exact: true }).click();
  await dialog(page).getByLabel('Ratio (%)').fill('10');
  await dialog(page).getByRole('button', { name: 'Add' }).click();
  await expect(row(page, 'Hardware')).toContainText('10%');
  await page.getByRole('tab', { name: 'Totals' }).click();
  await expect(row(page, 'Ball bearing 608').getByRole('cell').nth(4)).toHaveText('22');

  await rowAction(page, 'Wheel', 'Set spares or material');
  await dialog(page).getByLabel('Material').selectOption({ label: 'Aluminium 6061' });
  await dialog(page).getByLabel('Spares').fill('2');
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(row(page, 'Wheel')).toContainText('Set by hand');
  await expect(row(page, 'Wheel')).toContainText('Aluminium 6061');
  await page.getByRole('tab', { name: 'Overrides' }).click();
  await expect(row(page, 'Wheel')).toContainText('Aluminium 6061');

  // A missing revision blocks the release until it is set on the part.
  await expect(page.getByRole('button', { name: 'Release', exact: true })).toHaveCount(0);
  await api('PATCH', `/items/${wheel.id}`, { revision: 1 }, wheel.version);
  await page.reload();
  await page.getByRole('button', { name: 'Release', exact: true }).click();
  await dialog(page).getByLabel('Label').fill('Before regionals');
  await dialog(page).getByRole('button', { name: 'Release', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'v1 Before regionals' })).toBeVisible();
  // The draft was read again, so the next release works at once.
  await page.getByRole('link', { name: 'Back to all releases' }).click();
  await page.getByRole('button', { name: 'Release', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Release', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'v2' })).toBeVisible();
  await page.screenshot({ path: 'e2e/screenshots/release-desktop.png', fullPage: true, animations: 'disabled' });
  for (const path of ['', `?assembly=${mod.code}`, '/totals', '/spare-rules', '/custom-parts']) {
    await page.goto(`${base}/bom${path}`);
    await expect(page.getByRole('table').first()).toBeVisible();
    const file = `e2e/screenshots/bom${path.replace(/\W+/g, '-')}`;
    await page.screenshot({ path: `${file}-desktop.png`, fullPage: true, animations: 'disabled' });
    await page.setViewportSize({ width: 412, height: 839 });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.screenshot({ path: `${file}-phone.png`, fullPage: true, animations: 'disabled' });
    await page.setViewportSize({ width: 1280, height: 720 });
  }

  // Anyone can read it without signing in; the names that need a sign-in say so.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`${base}/bom/totals`);
  await expect(row(visitor, 'Ball bearing 608')).toContainText('22');
  await expect(visitor.getByRole('button', { name: 'Release', exact: true })).toHaveCount(0);
  await visitor.goto(`${base}/bom/spare-rules`);
  await expect(row(visitor, 'Partbook category')).toContainText('Sign in to see the name');
  await visitor.goto(`${base}/bom/releases/1`);
  await expect(visitor.getByRole('heading', { name: 'v1 Before regionals' })).toBeVisible();
  await visitor.context().close();
});

test('a move that would break BOM lines names them', async ({ page, request }) => {
  const { api, base, top, mod, add } = await project(page, request);
  const arm = await add('assembly', top.id, 'Arm');
  const gripper = await add('assembly', arm.id, 'Gripper');
  await api('POST', `${base}/bom/lines`, { parentItemId: arm.id, childKind: 'item', childId: gripper.id, quantity: 1 });
  await page.goto(`${base}/parts/${gripper.code}`);
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Move' }).click();
  await dialog(page).getByRole('combobox', { name: 'New parent assembly' }).fill(mod.code);
  await page.getByRole('option').click();
  await dialog(page).getByRole('button', { name: 'Move' }).click();
  await expect(dialog(page).getByText(/A-\d{4} Arm uses .*A-\d{4} Gripper/)).toBeVisible();
});

test('releasing a draft someone changed asks to load the latest', async ({ page, request }) => {
  const { api, base, top, wheel, mod } = await project(page, request);
  await api('PATCH', `/items/${wheel.id}`, { revision: 1 }, wheel.version);
  await api('POST', `${base}/bom/lines`, { parentItemId: top.id, childKind: 'item', childId: mod.id, quantity: 1 });
  await page.goto(`${base}/bom`);
  await page.getByRole('button', { name: 'Release', exact: true }).click();
  await api('POST', `${base}/bom/lines`, { parentItemId: mod.id, childKind: 'item', childId: wheel.id, quantity: 1 });
  await dialog(page).getByRole('button', { name: 'Release', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Load latest' }).click();
  await expect(dialog(page).getByText('(2 lines)')).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Release', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'v1' })).toBeVisible();
});

import { readFile } from 'node:fs/promises';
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

/** Opening a field for editing must not move the columns. */
async function expectSteadyColumns(page: Page, label: string) {
  const widths = () => page.getByRole('columnheader').evaluateAll((all) => all.map((h) => Math.round(h.getBoundingClientRect().width)));
  const before = await widths();
  await page.getByRole('button', { name: `${label}: ` }).click();
  await expect(page.getByRole('textbox', { name: label })).toBeFocused();
  const during = await widths();
  await page.keyboard.press('Escape');
  expect(during.map((w, i) => Math.abs(w - before[i]!) <= 2), `${label}: ${before.join()} -> ${during.join()}`).not.toContain(false);
}

/** Types over a value in a table; clicking the page title leaves the field, which saves. */
async function editCell(page: Page, label: string, value: string, shown = value) {
  await page.getByRole('button', { name: `${label}: ` }).click();
  await page.getByRole('textbox', { name: label }).fill(value);
  await page.getByRole('heading', { level: 1 }).click();
  await expect(page.getByRole('button', { name: `${label}: ${shown}`, exact: true })).toBeEnabled();
}

test('a BOM from the first line to a release', async ({ page, request, browser }) => {
  const { base, mod } = await project(page, request);
  await page.goto(`${base}/bom`);
  await expect(page.getByText('The BOM has no lines yet')).toBeVisible();
  await addLine(page, 'Part or assembly', 'Part or assembly', 'Swerve module', '4');
  await page.getByRole('navigation', { name: 'Assemblies' }).getByRole('link', { name: 'Swerve module' }).click();
  await addLine(page, 'Part or assembly', 'Part or assembly', 'Wheel', '1');
  await addLine(page, 'Partbook COTs', 'Partbook COTs', 'Ball bearing 608', '3');
  // The row has only the name; the rest is behind it.
  await expect(row(page, 'Ball bearing 608')).not.toContainText('EB-608');
  await page.getByRole('button', { name: 'Ball bearing 608', exact: true }).click();
  for (const text of ['Hardware / Bearings', '8 mm', 'EB-608', 'OB-608-2RS', 'Pack of 10 pcs']) await expect(dialog(page)).toContainText(text);
  await expect(dialog(page).getByRole('link', { name: 'SHOP-1' })).toHaveAttribute('href', 'https://shop.example.org/1');
  await expect(page.getByText('Added', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: 'e2e/screenshots/part-details-desktop.png', animations: 'disabled' });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.screenshot({ path: 'e2e/screenshots/part-details-dark-desktop.png', animations: 'disabled' });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.setViewportSize({ width: 412, height: 839 });
  await page.screenshot({ path: 'e2e/screenshots/part-details-phone.png', animations: 'disabled' });
  await page.setViewportSize({ width: 1280, height: 720 });
  await dialog(page).getByRole('button', { name: 'Close' }).click();
  await expect(dialog(page)).toHaveCount(0);
  await editCell(page, 'Quantity of Wheel', '2');
  await editCell(page, 'Quantity of Wheel', '1');
  await expectSteadyColumns(page, 'Quantity of Wheel');
  await expectSteadyColumns(page, 'Note of Wheel');
  await editCell(page, 'Note of Wheel', 'Check the tread on both sides before every match, and swap it when it is worn');
  await expectSteadyColumns(page, 'Note of Wheel');
  await page.getByRole('button', { name: 'Quantity of Wheel: ' }).click();
  await page.getByRole('textbox', { name: 'Quantity of Wheel' }).fill('12');
  await page.screenshot({ path: 'e2e/screenshots/bom-editing-desktop.png', animations: 'disabled' });
  // Moving on with Tab saves too.
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Quantity of Wheel: 12' })).toBeEnabled();
  await editCell(page, 'Quantity of Wheel', '1');
  await page.reload();
  await expect(row(page, 'Wheel')).toContainText('Check the tread');

  await page.getByRole('tab', { name: 'Custom COTs' }).click();
  await page.getByRole('button', { name: 'New custom COTs' }).click();
  await dialog(page).getByLabel('Name').fill('Mystery bearing');
  await dialog(page).getByRole('button', { name: 'Add' }).click();
  await expect(row(page, 'Mystery bearing')).toBeVisible();
  await page.goto(`${base}/bom?assembly=${mod.code}`);
  await addLine(page, 'Custom COTs', 'Custom COTs', 'Mystery bearing', '2');

  // Linking merges the custom part's line into the partbook one: 3 + 2.
  await page.getByRole('tab', { name: 'Custom COTs' }).click();
  await rowAction(page, 'Mystery bearing', 'Link to partbook');
  await dialog(page).getByRole('combobox', { name: 'Partbook COTs' }).fill('608');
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
  await expect(row(page, 'Ball bearing 608').getByRole('cell').nth(3)).toHaveText('22');

  await rowAction(page, 'Wheel', 'Override');
  await dialog(page).getByLabel('Material').selectOption({ label: 'Aluminium 6061' });
  await dialog(page).getByLabel('Spares').fill('2');
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(row(page, 'Wheel').getByText('Overridden')).toHaveCount(2);
  await expect(row(page, 'Wheel')).toContainText('Aluminium 6061');
  // Typing over the spares keeps the material; emptying them goes back to the rules.
  await expectSteadyColumns(page, 'Spares of Wheel');
  await editCell(page, 'Spares of Wheel', '3');
  await expect(row(page, 'Wheel')).toContainText('Aluminium 6061');
  await editCell(page, 'Spares of Wheel', '', '0');
  await expect(row(page, 'Wheel').getByText('Overridden')).toHaveCount(1);
  await editCell(page, 'Spares of Wheel', '2');
  await page.getByRole('tab', { name: 'Overrides' }).click();
  await expect(row(page, 'Wheel')).toContainText('Aluminium 6061');

  // A missing revision blocks the release until it is set on the part.
  await expect(page.getByRole('button', { name: 'Release', exact: true })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Totals' }).click();
  await expect(row(page, 'Wheel')).toContainText('Missing');
  await expect(page.getByRole('button', { name: 'Revision of Wheel: ' })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Parts', exact: true }).click();
  await expect(page.getByPlaceholder('Search by name or part number')).toBeVisible();
  await expectSteadyColumns(page, 'Revision of Wheel');
  await editCell(page, 'Revision of Wheel', '1');
  await page.getByRole('tab', { name: 'BOM', exact: true }).click();
  await page.getByRole('button', { name: 'Release', exact: true }).click();
  await dialog(page).getByLabel('Label').fill('Before regionals');
  await dialog(page).getByRole('button', { name: 'Release', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'v1 Before regionals' })).toBeVisible();
  // The draft was read again, so the next release works at once.
  await page.getByRole('link', { name: 'Back to all releases' }).click();
  await page.getByRole('button', { name: 'Release', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Release', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'v2' })).toBeVisible();
  // A correction of v2; its address has a point in it and also opens directly.
  await page.getByRole('link', { name: 'Back to all releases' }).click();
  await page.getByRole('button', { name: 'Release', exact: true }).click();
  await dialog(page).getByLabel('Version').selectOption('v2.1: correction');
  await page.screenshot({ path: 'e2e/screenshots/release-dialog-desktop.png', animations: 'disabled' });
  await dialog(page).getByRole('button', { name: 'Release', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'v2.1' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'v2.1' })).toBeVisible();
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

  await page.goto(`${base}/bom/releases/1`);
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export COTs as CSV' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^AB-.*-BOM-v1-cots\.csv$/);
  expect(await readFile(await download.path(), 'utf8')).toContain('Ball bearing 608,Example Bearings / EB-608; Other Bearings / OB-608; Other Bearings / OB-608-2RS,COTs,20,2,22');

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

test('a new assembly missing from the totals is named there and counts once it has a quantity', async ({ page, request }) => {
  const { base } = await project(page, request);
  await page.goto(`${base}/bom/totals`);
  await expect(page.getByText('2 items have no quantity yet, so the totals leave them out')).toBeVisible();
  await page.screenshot({ path: 'e2e/screenshots/bom-unused-totals-desktop.png', fullPage: true, animations: 'disabled' });
  await page.getByRole('link', { name: /: Swerve module$/ }).click();
  await expect(row(page, 'Swerve module')).toContainText('No quantity yet');
  await page.screenshot({ path: 'e2e/screenshots/bom-unused-lines-desktop.png', fullPage: true, animations: 'disabled' });
  await page.setViewportSize({ width: 412, height: 839 });
  await page.screenshot({ path: 'e2e/screenshots/bom-unused-lines-phone.png', fullPage: true, animations: 'disabled' });
  await page.setViewportSize({ width: 1280, height: 720 });
  await editCell(page, 'Quantity of Swerve module', '4');
  await expect(row(page, 'Swerve module')).not.toContainText('No quantity yet');
  await page.getByRole('tab', { name: 'Totals' }).click();
  await expect(row(page, 'Swerve module').getByRole('cell').nth(4)).toHaveText('4');
});

test('a release is renamed and shared with a link that can be deleted', async ({ page, request, browser }) => {
  const { api, base, top, mod, wheel } = await project(page, request);
  await api('PATCH', base, { visibility: 'private' }, 1);
  await api('PATCH', `/items/${wheel.id}`, { revision: 1 }, wheel.version);
  await api('POST', `${base}/bom/lines`, { parentItemId: top.id, childKind: 'item', childId: mod.id, quantity: 4 });
  await api('POST', `${base}/bom/lines`, { parentItemId: mod.id, childKind: 'item', childId: wheel.id, quantity: 1 });
  await page.goto(`${base}/bom`);
  await page.getByRole('button', { name: 'Release', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Release', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'v1' })).toBeVisible();

  await page.getByRole('button', { name: 'Rename' }).click();
  await dialog(page).getByLabel('Label').fill('For the sponsor');
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: 'v1 For the sponsor' })).toBeVisible();

  await page.getByRole('button', { name: 'Create link' }).click();
  const shown = page.getByText(/\/shared\/bom-releases\//);
  await expect(shown).toBeVisible();
  const url = (await shown.textContent())!;
  await expect(page.getByText('Link created')).toHaveCount(0, { timeout: 15_000 });
  await page.screenshot({ path: 'e2e/screenshots/release-shared-desktop.png', fullPage: true, animations: 'disabled' });
  await page.setViewportSize({ width: 412, height: 839 });
  await page.screenshot({ path: 'e2e/screenshots/release-shared-phone.png', fullPage: true, animations: 'disabled' });
  await page.setViewportSize({ width: 1280, height: 720 });

  // Someone without an account sees this release and nothing else of the private project, and is never sent to sign in.
  const visitor = await (await browser.newContext()).newPage();
  const visited: string[] = [];
  visitor.on('framenavigated', (f) => visited.push(f.url()));
  await visitor.goto(url);
  await expect(visitor.getByRole('heading', { name: 'v1 For the sponsor' })).toBeVisible();
  await expect(row(visitor, 'Wheel').first()).toBeVisible();
  expect(visited.filter((u) => u !== url)).toEqual([]);
  await visitor.screenshot({ path: 'e2e/screenshots/shared-release-desktop.png', fullPage: true, animations: 'disabled' });
  await visitor.setViewportSize({ width: 412, height: 839 });
  await visitor.screenshot({ path: 'e2e/screenshots/shared-release-phone.png', fullPage: true, animations: 'disabled' });

  await page.getByRole('button', { name: 'Delete link' }).click();
  await dialog(page).getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByRole('button', { name: 'Create link' })).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByText('This link does not work')).toBeVisible();
  await visitor.context().close();
});

test('the assembly sidebar collapses to a rail, folds, and is a drawer on a phone', async ({ page, request }) => {
  const { base, mod, add } = await project(page, request);
  await add('assembly', mod.id, 'Steering gearbox');
  await page.goto(`${base}/bom`);
  const nav = page.getByRole('navigation', { name: 'Assemblies' });
  const table = page.getByRole('table');
  await nav.getByRole('button', { name: 'Collapse Swerve module' }).click();
  await expect(nav.getByRole('link', { name: 'Steering gearbox' })).toHaveCount(0);
  const docked = (await table.boundingBox())!;
  await page.getByRole('button', { name: 'Collapse assembly sidebar' }).click();
  await expect(nav).toBeHidden();
  const wide = (await table.boundingBox())!;
  expect(wide.width).toBeGreaterThan(docked.width + 100);

  // The choice lasts; the panel opens over the lines without moving them.
  await page.reload();
  await expect(table).toBeVisible();
  await expect(nav).toBeHidden();
  await page.getByRole('button', { name: 'Assemblies', exact: true }).hover();
  await expect(nav).toBeVisible();
  expect(await table.boundingBox()).toEqual(wide);
  await page.screenshot({ path: 'e2e/screenshots/bom-rail-desktop.png', animations: 'disabled' });
  await nav.getByRole('link', { name: 'Swerve module' }).click();
  await expect(page.getByRole('heading', { name: 'Swerve module' })).toBeVisible();
  await expect(nav).toBeHidden();

  await page.setViewportSize({ width: 412, height: 839 });
  await page.getByRole('button', { name: 'Assemblies', exact: true }).click();
  await expect(nav.getByRole('link', { name: 'Steering gearbox' })).toBeVisible();
  await page.screenshot({ path: 'e2e/screenshots/bom-drawer-phone.png', animations: 'disabled' });
  await nav.getByRole('link', { name: 'Steering gearbox' }).click();
  await expect(page.getByRole('heading', { name: 'Steering gearbox' })).toBeVisible();
  await expect(nav).toHaveCount(0);
});

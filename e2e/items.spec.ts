import { expect, test, type Page } from '@playwright/test';
import { apiOf, signIn, unique, type ApiItem } from './support/app';

const dialog = (page: Page) => page.getByRole('dialog');

async function create(page: Page, type: string, name: string) {
  await page.getByRole('button', { name: 'New item' }).click();
  await dialog(page).getByLabel('Type').selectOption({ label: type });
  await dialog(page).getByRole('textbox', { name: 'Name' }).fill(name);
  await dialog(page).getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
}

test('an editor creates, edits and moves items', async ({ page, request, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await signIn(page, 'eva');
  await page.goto('/projects/ab/26/parts');
  const arm = unique('Arm');
  await create(page, 'Assembly', arm);
  const armUrl = page.url();

  // Items made from an assembly's page go into it.
  const frame = unique('Frame');
  await create(page, 'Multibody part', frame);
  // Its parts are added from its own page, which stays open for the next one.
  const rail = unique('Rail');
  await page.getByRole('button', { name: 'Add part' }).click();
  await dialog(page).getByRole('textbox', { name: 'Name' }).fill(rail);
  await page.screenshot({ path: 'e2e/screenshots/add-made-part-desktop.png', animations: 'disabled' });
  await dialog(page).getByRole('button', { name: 'Create' }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: frame })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: rail })).toContainText(/AB-26-P-\d{4}/);
  await page.screenshot({ path: 'e2e/screenshots/made-parts-desktop.png', animations: 'disabled' });
  await page.goto(armUrl);
  const plate = unique('Plate');
  await create(page, 'Part', plate);

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const source = dialog(page).getByLabel('Source multibody part');
  await source.selectOption(await source.locator('option', { hasText: frame }).getAttribute('value'));
  await dialog(page).getByLabel('Material').selectOption({ label: 'Aluminium 6061' });
  await dialog(page).getByLabel('Revision').fill('3');
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByText('R03')).toBeVisible();
  await expect(page.getByText('Aluminium 6061')).toBeVisible();
  await expect(page.getByRole('link', { name: frame })).toBeVisible();

  await page.getByRole('button', { name: 'Copy Part number' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^AB-26-P-\d{4}$/);

  // Move the assembly below another one; its folder follows.
  const base = await (await apiOf(page, request))<ApiItem>('POST', '/projects/ab/26/items', {
    type: 'assembly', name: unique('Base'), parentId: (await topOf(page, request)).id,
  });
  await page.goto(armUrl);
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Move' }).click();
  await dialog(page).getByRole('combobox', { name: 'New parent assembly' }).fill(base.code);
  await page.getByRole('option').click();
  await dialog(page).getByRole('button', { name: 'Move' }).click();
  await expect(page.getByText(new RegExp(`^AB-26-${base.code}/AB-26-A-\\d{4}$`))).toBeVisible();
});

async function topOf(page: Page, request: Parameters<typeof apiOf>[1]): Promise<ApiItem> {
  const api = await apiOf(page, request);
  return (await api<{ items: ApiItem[] }>('GET', '/projects/ab/26/items')).items.find((i) => i.code === 'A-0000')!;
}

test('a conflicting edit asks to load the latest and keeps the other change', async ({ page, request }) => {
  await signIn(page, 'eva');
  const api = await apiOf(page, request);
  const item = await api<ApiItem>('POST', '/projects/ab/26/items', { type: 'part', name: unique('Spacer'), parentId: (await topOf(page, request)).id });
  await page.goto(`/projects/ab/26/parts/${item.code}`);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await dialog(page).getByRole('textbox', { name: 'Name' }).fill('Mine');
  const theirs = unique('Theirs');
  await api('PATCH', `/items/${item.id}`, { name: theirs }, item.version);
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(dialog(page).getByText('Someone else changed this.')).toBeVisible();
  await expect(dialog(page).getByRole('button', { name: 'Save' })).toBeDisabled();
  await dialog(page).getByRole('button', { name: 'Load latest' }).click();
  await expect(dialog(page).getByRole('textbox', { name: 'Name' })).toHaveValue(theirs);
  await dialog(page).getByRole('textbox', { name: 'Description' }).fill('Added after reloading');
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: theirs })).toBeVisible();
  await expect(page.getByText('Added after reloading')).toBeVisible();
  await api('PATCH', `/items/${item.id}`, { description: 'Sits between the bearing and the gear.\nCut to length after welding.' }, item.version + 2);
  await page.reload();
  await expect(page.getByText('Cut to length after welding.')).toBeVisible();
  await page.screenshot({ path: 'e2e/screenshots/item-description-desktop.png', animations: 'disabled' });
  await page.setViewportSize({ width: 412, height: 839 });
  await page.screenshot({ path: 'e2e/screenshots/item-description-phone.png', animations: 'disabled' });
});

test('an admin marks a part obsolete and restores it', async ({ page, request }) => {
  await signIn(page, 'ada');
  const api = await apiOf(page, request);
  const name = unique('Bracket');
  const item = await api<ApiItem>('POST', '/projects/ab/26/items', { type: 'part', name, parentId: (await topOf(page, request)).id });
  await page.goto(`/projects/ab/26/parts/${item.code}`);
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Mark obsolete' }).click();
  await dialog(page).getByRole('button', { name: 'Mark obsolete' }).click();
  await expect(page.getByText('Obsolete', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Back to all parts' }).click();
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.getByRole('link', { name })).toHaveCount(0);

  await page.goto(`/projects/ab/26/parts/${item.code}`);
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Restore' }).click();
  await dialog(page).getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByText('Obsolete', { exact: true })).toHaveCount(0);
});

test('a revision is changed in the item list, and leaving the field does not open a row', async ({ page, request }) => {
  await signIn(page, 'eva');
  const api = await apiOf(page, request);
  const name = unique('Pulley');
  await api('POST', '/projects/ab/26/items', { type: 'part', name, parentId: (await topOf(page, request)).id });
  await page.goto('/projects/ab/26/parts');
  await page.getByRole('button', { name: `Revision of ${name}: ` }).press('Enter');
  await expect(page.getByRole('textbox', { name: `Revision of ${name}` })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: `Revision of ${name}: ` })).toBeFocused();
  await page.getByRole('button', { name: `Revision of ${name}: ` }).click();
  await page.getByRole('textbox', { name: `Revision of ${name}` }).fill('7');
  await page.getByRole('row').nth(1).getByRole('cell').nth(3).click();
  await expect(page.getByRole('row').filter({ hasText: name })).toContainText('R07');
  await expect(page).toHaveURL(/\/parts$/);
  await page.reload();
  await expect(page.getByRole('row').filter({ hasText: name })).toContainText('R07');
});

test('part of a part number lists what matches', async ({ page }) => {
  await signIn(page, 'eva');
  await page.goto('/');
  await page.getByLabel('Find by part number').fill('demo-p-02');
  await page.getByRole('button', { name: 'Find' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'AB-DEMO-P-0201' })).toContainText('Gear 20T');
  await page.screenshot({ path: 'e2e/screenshots/search-desktop.png', animations: 'disabled' });
  await page.getByLabel('Find by part number').fill('no such number');
  await page.getByRole('button', { name: 'Find' }).click();
  await expect(page.getByText('No part number contains “no such number”')).toBeVisible();
  await page.screenshot({ path: 'e2e/screenshots/search-none-desktop.png', animations: 'disabled' });
  await page.getByLabel('Find by part number').fill('AB-DEMO-P-0201');
  await page.getByRole('button', { name: 'Find' }).click();
  await expect(page.getByRole('heading', { name: 'Gear 20T' })).toBeVisible();
});

test('several parts get one material at once', async ({ page, request }) => {
  await signIn(page, 'eva');
  const api = await apiOf(page, request);
  const group = unique('Bracket');
  const parentId = (await topOf(page, request)).id;
  for (const side of ['left', 'right']) await api('POST', '/projects/ab/26/items', { type: 'part', name: `${group} ${side}`, parentId });
  await page.goto('/projects/ab/26/parts');
  await page.getByPlaceholder('Search by name or part number').fill(group);
  const rows = page.getByRole('row').filter({ hasText: group });
  await expect(rows).toHaveCount(2);
  await page.getByRole('checkbox', { name: 'Select all' }).check({ force: true });
  await page.getByRole('combobox', { name: 'Set material' }).selectOption({ label: 'Aluminium 6061' });
  await page.screenshot({ path: 'e2e/screenshots/set-material-desktop.png', animations: 'disabled' });
  await page.setViewportSize({ width: 412, height: 839 });
  await page.screenshot({ path: 'e2e/screenshots/set-material-phone.png', animations: 'disabled' });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText('Material set for 2 parts')).toBeVisible();
  await expect(rows.filter({ hasText: 'Aluminium 6061' })).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Apply' })).toHaveCount(0);
  await page.reload();
  await expect(rows.filter({ hasText: 'Aluminium 6061' })).toHaveCount(2);
});

test('the folder path is copied from the menu of a row', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await signIn(page, 'eva');
  await page.goto('/projects/ab/demo/parts');
  await page.getByRole('row').filter({ hasText: 'Gear 20T' }).getByRole('button', { name: /actions/i }).click();
  await page.getByRole('menuitem', { name: 'Copy folder path' }).click();
  await expect(page.getByText('AB-DEMO-A-0100/AB-DEMO-A-0200')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('AB-DEMO-A-0100/AB-DEMO-A-0200');
  await expect(page).toHaveURL(/\/parts$/);
});

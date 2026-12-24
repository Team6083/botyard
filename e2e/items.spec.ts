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
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^ab-26-P-\d{4}$/);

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
  await expect(page.getByText(new RegExp(`^ab-26-${base.code}/ab-26-A-\\d{4}$`))).toBeVisible();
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

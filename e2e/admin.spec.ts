import { expect, test, type Page } from '@playwright/test';
import { apiOf, signIn, unique } from './support/app';

const dialog = (page: Page) => page.getByRole('dialog');
const row = (page: Page, name: string) => page.getByRole('row').filter({ hasText: name });
/** Keys and names no other run or parallel test uses. */
const id = () => `${Date.now().toString(36).slice(-6)}${Math.floor(Math.random() * 1296).toString(36).padStart(2, '0')}`;
const rowAction = async (page: Page, name: string, action: string) => {
  await row(page, name).getByRole('button', { name: /actions/i }).click();
  await page.getByRole('menuitem', { name: action }).click();
};
const shoot = async (page: Page, name: string) => {
  await page.screenshot({ path: `e2e/screenshots/${name}-desktop.png`, fullPage: true, animations: 'disabled' });
  await page.setViewportSize({ width: 412, height: 839 });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.screenshot({ path: `e2e/screenshots/${name}-phone.png`, fullPage: true, animations: 'disabled' });
  await page.setViewportSize({ width: 1280, height: 720 });
};

test('an admin sets up an organization, a project and its access', async ({ page, browser }) => {
  // Someone can only be found after they have signed in once.
  const eva = await (await browser.newContext()).newPage();
  await signIn(eva, 'eva');
  await expect(eva.getByRole('heading', { level: 1 })).toBeVisible();

  await signIn(page, 'ada');
  const key = `o${id()}`;
  await page.getByRole('button', { name: 'New organization' }).click();
  await dialog(page).getByLabel('Name').fill(`Org ${key}`);
  await dialog(page).getByLabel('Key').fill('Not OK');
  await dialog(page).getByRole('button', { name: 'Add' }).click();
  await expect(dialog(page).getByText('Use 1 to 16 lowercase letters and digits.')).toBeVisible();
  await dialog(page).getByLabel('Key').fill(key);
  await dialog(page).getByRole('button', { name: 'Add' }).click();
  await expect(page).toHaveURL(new RegExp(`/orgs/${key}$`));

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await dialog(page).getByLabel('Name').fill(`Renamed ${key}`);
  await expect(dialog(page).getByLabel('Prefix')).toHaveValue(key.toUpperCase());
  await dialog(page).getByLabel('Prefix').fill(`T-${key}`);
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: `Renamed ${key}`, exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'New project' }).click();
  await dialog(page).getByLabel('Name').fill('Setup robot');
  await dialog(page).getByLabel('Key').fill('27a');
  await expect(dialog(page).getByText(`T-${key}-27A`)).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('heading', { name: 'Setup robot' }).first()).toBeVisible();
  const base = `/projects/${key}/27a`;
  await eva.goto(base);
  await expect(eva.getByText('Not found')).toBeVisible();

  await page.getByRole('tab', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Add access' }).click();
  await dialog(page).getByRole('combobox', { name: 'Person' }).fill('eva');
  await page.getByRole('option', { name: /Eva Editor/ }).click();
  await dialog(page).getByRole('button', { name: 'Add' }).click();
  await expect(row(page, 'Eva Editor')).toContainText('Viewer');
  // The name shown is built from these claims; without them it would quietly fall back to the recorded name.
  const api = await apiOf(page, page.request);
  expect(await api('GET', `${base}/bindings`)).toMatchObject({
    items: [{ subjectProfile: { given_name: 'Eva', family_name: 'Editor' }, createdBy: { profile: { given_name: 'Ada', family_name: 'Admin' } } }],
  });
  await eva.goto(base);
  await expect(eva.getByRole('heading', { name: 'Setup robot' }).first()).toBeVisible();
  await expect(eva.getByRole('tab', { name: 'Settings' })).toHaveCount(0);

  await rowAction(page, 'Eva Editor', 'Edit');
  // The checkbox itself is visually hidden; people click its name.
  await dialog(page).getByText('Admin', { exact: true }).click();
  await expect(dialog(page).getByRole('checkbox', { name: 'Admin' })).toBeChecked();
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(row(page, 'Eva Editor')).toContainText('Admin');
  await expect(row(page, 'Eva Editor')).toContainText('Viewer');
  await eva.goto(`${base}/settings`);
  await expect(eva.getByRole('button', { name: 'Add access' })).toBeVisible();
  // Only server admins change prefixes and materials.
  await expect(eva.getByRole('button', { name: 'Change prefix' })).toHaveCount(0);
  await expect(eva.getByRole('link', { name: 'Admin' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await dialog(page).getByLabel('Visibility').selectOption({ label: 'Public' });
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Public').first()).toBeVisible();

  await page.getByRole('button', { name: 'Change prefix' }).click();
  await expect(dialog(page).getByText('part number of 1 item changes')).toBeVisible();
  await dialog(page).getByLabel('New prefix').fill(`Robot-${key}`);
  await dialog(page).getByLabel(/^Type the current prefix/).fill(`T-${key}-27A`);
  await page.screenshot({ path: 'e2e/screenshots/prefix-desktop.png', animations: 'disabled' });
  await dialog(page).getByRole('button', { name: 'Change prefix' }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByText(`T-${key}-27A`, { exact: true })).toBeVisible();
  await expect(page.getByText(`Robot-${key}`).first()).toBeVisible();
  await shoot(page, 'settings');
  // The old number still finds the item.
  await page.goto(`/pn/T-${key}-27A-A-0000`);
  await expect(page.getByText(`Robot-${key}-A-0000`).first()).toBeVisible();

  await page.goto(`${base}/settings`);
  await rowAction(page, 'Eva Editor', 'Delete');
  await dialog(page).getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('No access given here yet')).toBeVisible();
  await page.goto(`/orgs/${key}`);
  await expect(page.getByRole('heading', { name: 'Access', exact: true })).toBeVisible();
  await shoot(page, 'org-admin');

  await page.getByRole('button', { name: 'Archive' }).click();
  await dialog(page).getByRole('button', { name: 'Archive' }).click();
  await expect(page.getByText('Everything in this organization is read-only.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'New project' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add access' })).toHaveCount(0);
  await shoot(page, 'org-archived');
  await page.goto(`${base}/parts`);
  await expect(page.getByText('Organization archived')).toBeVisible();
  await expect(page.getByRole('button', { name: 'New item' })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Settings' })).toHaveCount(0);
  await page.goto(`/orgs/${key}`);
  await page.getByRole('button', { name: 'Unarchive' }).click();
  await dialog(page).getByRole('button', { name: 'Unarchive' }).click();
  await expect(page.getByRole('button', { name: 'New project' })).toBeVisible();
  await eva.context().close();
});

test('a server admin adds and retires a material', async ({ page }) => {
  await signIn(page, 'ada');
  await page.getByRole('link', { name: 'Admin' }).click();
  const name = unique('Polycarbonate');
  const add = async () => {
    await page.getByRole('button', { name: 'New material' }).click();
    await dialog(page).getByLabel('Name').fill(name);
    await dialog(page).getByRole('button', { name: 'Add' }).click();
  };
  await add();
  await expect(row(page, name)).toContainText('In use');
  await expect(dialog(page)).toHaveCount(0);
  await add();
  await expect(dialog(page).getByText('There is already a material with this name.')).toBeVisible();
  await page.keyboard.press('Escape');
  await rowAction(page, name, 'Edit');
  await dialog(page).getByLabel('Status').selectOption({ label: 'Retired' });
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(row(page, name)).toContainText('Retired');
  await shoot(page, 'materials');
});

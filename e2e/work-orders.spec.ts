import { devices, expect, test, type Page } from '@playwright/test';
import { signIn, unique } from './support/app';

const shot = (page: Page, name: string) => page.screenshot({ path: `e2e/screenshots/work-orders-${name}.png`, fullPage: true, animations: 'disabled' });

test('an order is placed, accepted, made, inspected and completed', async ({ page }) => {
  await signIn(page, 'ada');
  const title = unique('Spares');
  await page.getByRole('link', { name: 'Work orders' }).first().click();
  await page.getByRole('link', { name: 'New order' }).click();
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Part name').fill('Side plate');
  await page.getByLabel('Quantity').fill('2');
  await page.getByRole('button', { name: 'Add another part' }).click();
  const second = page.getByRole('group', { name: 'Part 2' });
  await second.getByLabel('Part name').fill('Spacer');
  await shot(page, 'new-desktop');
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await expect(page.getByText('0 of 2 completed')).toBeVisible();
  await shot(page, 'order-desktop');

  await page.getByRole('link', { name: 'Side plate' }).click();
  await page.getByRole('button', { name: 'Accept' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Process').selectOption('Laser cutting');
  await dialog.getByLabel('Assigned to').click();
  await page.getByRole('option', { name: /Ada Admin/ }).click();
  await shot(page, 'accept-desktop');
  await dialog.getByRole('button', { name: 'Accept' }).click();
  await page.getByRole('button', { name: 'Start work' }).click();

  await page.getByRole('button', { name: 'Report production' }).click();
  await expect(dialog.getByLabel('Parts made')).toHaveValue('2');
  await dialog.getByRole('button', { name: 'Report production' }).click();
  await page.getByRole('button', { name: 'Report inspection' }).click();
  await expect(dialog.getByLabel('Passed')).toHaveValue('2');
  await shot(page, 'inspect-desktop');
  await dialog.getByRole('button', { name: 'Report inspection' }).click();
  await expect(page.getByText('Completed', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Process: Laser cutting')).toBeVisible();
  await shot(page, 'one-desktop');

  // Voiding the inspection takes the work back.
  await page.getByRole('row', { name: /Inspection/ }).getByRole('button').click();
  await page.getByRole('menuitem', { name: 'Void' }).click();
  await dialog.getByLabel('Reason').fill('Measured the wrong part');
  await dialog.getByRole('button', { name: 'Void' }).click();
  await expect(page.getByText('In progress', { exact: true }).first()).toBeVisible();
});

test('someone without a role orders and cancels, but manages nothing', async ({ page }) => {
  await signIn(page, 'eva');
  await page.goto('/work-orders/new');
  await page.getByLabel('Title').fill(unique('Bracket'));
  await page.getByLabel('Part name').fill('Bracket');
  await page.getByRole('button', { name: 'Submit' }).click();
  await page.getByRole('link', { name: 'Bracket', exact: false }).last().click();
  await expect(page.getByRole('button', { name: 'Accept' })).toHaveCount(0);
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Cancel work order' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel work order' }).click();
  await expect(page.getByText('Cancelled', { exact: true }).first()).toBeVisible();
  await page.goto('/work-orders');
  await expect(page.getByRole('tab', { name: 'Settings' })).toHaveCount(0);
});

test('processes and access are managed in the settings', async ({ page }) => {
  await signIn(page, 'ada');
  await page.goto('/work-orders/settings');
  const name = unique('Turning');
  await page.getByRole('button', { name: 'New process' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill(name);
  await page.getByRole('dialog').getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('cell', { name })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add access' })).toBeVisible();
  await shot(page, 'settings-desktop');
  await page.goto('/work-orders?status=all');
  await expect(page.getByRole('link', { name: /^WO-/ }).first()).toBeVisible();
  await shot(page, 'list-desktop');
});

test('a token that work-orders refuses stops only its pages', async ({ page }) => {
  await page.route('http://localhost:28082/**', (route) =>
    route.fulfill({ status: 401, headers: { 'Access-Control-Allow-Origin': '*' }, json: { error: { code: 'unauthenticated', message: 'audience' } } }));
  await signIn(page, 'eva');
  await page.goto('/work-orders');
  await expect(page.getByRole('main').getByRole('button', { name: 'Sign in again' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Robot 26' })).toBeVisible();
});

test.describe('phone', () => {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['Pixel 7'];
  test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });
  test('the pages fit', async ({ page }) => {
    await signIn(page, 'eva');
    await page.goto('/work-orders/new');
    await page.getByLabel('Title').fill(unique('Phone'));
    await page.getByLabel('Part name').fill('Cover');
    await shot(page, 'new-phone');
    await page.getByRole('button', { name: 'Submit' }).click();
    await page.getByRole('link', { name: /Cover/ }).click();
    await expect(page.getByText('Production and inspection')).toBeVisible();
    await shot(page, 'one-phone');
    await page.goto('/work-orders');
    await expect(page.getByRole('link', { name: /Cover/ }).first()).toBeVisible();
    await shot(page, 'list-phone');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

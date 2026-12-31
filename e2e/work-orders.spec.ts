import { devices, expect, test, type Page } from '@playwright/test';
import { apiOf, signIn, unique } from './support/app';
import { WORK_ORDERS_URL } from './support/env';

const shot = (page: Page, name: string) => page.screenshot({ path: `e2e/screenshots/work-orders-${name}.png`, fullPage: true, animations: 'disabled' });

test('an order is placed, accepted, made, inspected and completed', async ({ page }) => {
  await signIn(page, 'ada');
  const title = unique('Spares');
  await page.getByRole('link', { name: 'Work orders' }).first().click();
  await page.getByRole('link', { name: 'New order' }).click();
  await page.getByLabel('Title').fill(title);
  const first = page.getByRole('group', { name: 'Part 1' });
  await first.getByLabel('Project').selectOption('Alpha Bots / Demo robot');
  await first.getByRole('combobox', { name: 'Part', exact: false }).last().fill('Side');
  await page.getByRole('option', { name: /Side plate/ }).click();
  await first.getByLabel('Quantity').fill('2');
  await page.getByRole('button', { name: 'Add another part' }).click();
  const second = page.getByRole('group', { name: 'Part 2' });
  await second.getByLabel('Project').selectOption('Not in a project');
  await second.getByLabel('Part name').fill('Spacer');
  await second.getByLabel('Material').selectOption('Aluminium 6061');
  await shot(page, 'new-desktop');
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await expect(page.getByText('0 of 2 completed')).toBeVisible();
  await shot(page, 'order-desktop');

  await page.getByRole('link', { name: 'Side plate' }).click();
  await expect(page.getByRole('heading', { name: /^WO-\d+ Side plate/ })).toBeVisible();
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

  // One part has to be fixed: it is the one still needed, not one more.
  await page.getByRole('button', { name: 'Report inspection' }).click();
  await dialog.getByLabel('Passed').fill('1');
  await dialog.getByLabel('Rework').fill('1');
  await dialog.getByRole('button', { name: 'Report inspection' }).click();
  await expect(page.getByText('Failed inspection so far: Rework 1.')).toBeVisible();
  await shot(page, 'rework-desktop');
  await page.getByRole('button', { name: 'Report production' }).click();
  await expect(dialog.getByLabel('Parts made')).toHaveValue('1');
});

test('accepted work orders go to a vendor, come back, are inspected and close the job', async ({ page, request }) => {
  await signIn(page, 'ada');
  const vendor = unique('Vendor');
  const parts = [unique('Hub'), unique('Shaft')];
  // Ordering and accepting are covered above.
  const api = await apiOf(page, request, WORK_ORDERS_URL);
  const { items: processes } = await api<{ items: { id: string }[] }>('GET', '/workshops/main/processes');
  const order = await api<{ workOrders: { id: string; version: number }[] }>('POST', '/orders', {
    title: unique('Outsourced'), items: parts.map((name) => ({ part: { name }, quantity: 2, processId: processes[0]!.id })),
  });
  for (const w of order.workOrders) await api('POST', `/work-orders/${w.id}/accept`, {}, w.version);

  await page.goto('/work-orders/outsource');
  await page.getByRole('link', { name: 'New outsource job' }).click();
  await page.getByLabel('Vendor').selectOption('New vendor…');
  await page.getByLabel('Name of the new vendor').fill(vendor);
  await page.getByLabel('Contact').fill('shop@example.org');
  await page.getByLabel('Expected ready').fill('2030-01-15');
  await page.getByLabel('Note').fill('Quote: https://example.org/quote, valid for a week.');
  for (const name of parts) await page.getByRole('row', { name: new RegExp(name) }).getByText('Accepted').click();
  await expect(page.getByText('2 of up to 100 picked')).toBeVisible();
  await shot(page, 'outsource-new-desktop');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page.getByRole('heading', { name: new RegExp(`^OS-\\d+ ${vendor}`) })).toBeVisible();
  await expect(page.getByRole('link', { name: 'https://example.org/quote' })).toBeVisible();
  await shot(page, 'outsource-draft-desktop');
  const job = page.url();

  // The steps before confirming may be skipped.
  await page.getByRole('button', { name: 'Other stage' }).click();
  await page.getByRole('menuitem', { name: 'Confirmed' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Its 2 work orders go to in progress.')).toBeVisible();
  await shot(page, 'outsource-confirm-desktop');
  await dialog.getByRole('button', { name: 'Confirm job' }).click();
  await expect(page.getByRole('button', { name: 'Next: Material sent' })).toBeVisible();

  // One arrives whole, the other in part.
  await page.getByRole('button', { name: 'Receive parts' }).click();
  await expect(dialog.getByLabel('Received')).toHaveCount(2);
  await expect(dialog.getByLabel('Received').first()).toHaveValue('2');
  await dialog.getByLabel('Received').nth(1).fill('1');
  await shot(page, 'outsource-receive-desktop');
  await dialog.getByRole('button', { name: 'Receive parts' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'Receive parts' }).click();
  await expect(dialog.getByLabel('Received').first()).toHaveValue('');
  await expect(dialog.getByLabel('Received').nth(1)).toHaveValue('1');
  await dialog.getByRole('button', { name: 'Receive parts' }).click();
  await expect(page.getByText('Stage: Confirmed → All received')).toBeVisible();

  for (const name of parts) {
    await page.goto(job);
    await page.getByRole('link', { name }).first().click();
    await expect(page.getByRole('link', { name: new RegExp(`^OS-\\d+ ${vendor}`) })).toBeVisible();
    await page.getByRole('button', { name: 'Report inspection' }).click();
    await dialog.getByRole('button', { name: 'Report inspection' }).click();
    await expect(page.getByText('Completed', { exact: true }).first()).toBeVisible();
  }
  await shot(page, 'outsource-work-order-desktop');
  await page.goto(job);
  await expect(page.getByText('Closed', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('2 of 2 completed')).toBeVisible();
  await shot(page, 'outsource-closed-desktop');
  await page.goto('/work-orders/outsource?stage=all');
  await expect(page.getByRole('link', { name: new RegExp(vendor) })).toBeVisible();
  await shot(page, 'outsource-list-desktop');
});

test('a manager reviews and arranges several at once, and whoever gets them sees them first', async ({ page, request }) => {
  // Rows are picked by keyboard: the bar of the picked ones may cover the next row.
  await signIn(page, 'ada');
  const api = await apiOf(page, request, WORK_ORDERS_URL);
  const names = [unique('Bracket A'), unique('Bracket B')];
  await api('POST', '/orders', { title: unique('Review'), items: names.map((name) => ({ part: { name, material: 'Aluminium 6061' }, quantity: 3, note: 'Deburr the edges', stockSpec: '3 mm sheet', dueDate: '2020-01-05' })) });
  await page.goto('/work-orders?view=review');
  for (const name of names) await page.getByRole('row', { name: new RegExp(name) }).getByRole('checkbox').press('Space');
  await shot(page, 'review-desktop');
  await page.getByRole('button', { name: 'Accept 2' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Process').selectOption('Laser cutting');
  await shot(page, 'review-accept-desktop');
  await dialog.getByRole('button', { name: 'Accept' }).click();
  await expect(page.getByText('2 work orders accepted')).toBeVisible();

  await page.goto('/work-orders?view=plan');
  await page.getByRole('button', { name: /group/i }).first().click();
  await page.getByRole('menuitemradio', { name: 'Stock' }).or(page.getByRole('menuitem', { name: 'Stock' })).first().click();
  await expect(page.getByText(/^3 mm sheet \(\d+\)$/)).toBeVisible();
  await expect(page.getByRole('menu')).toHaveCount(0);
  for (const name of names) await page.getByRole('row', { name: new RegExp(name) }).getByRole('checkbox').press('Space');
  await shot(page, 'plan-desktop');
  await page.getByRole('button', { name: 'Arrange 2' }).click();
  await dialog.getByLabel('Assigned to').fill('Ada');
  await page.getByRole('option', { name: /Ada Admin/ }).click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('2 work orders changed')).toBeVisible();
  // Assigned work is out of the way, unless asked for.
  for (const name of names) await expect(page.getByRole('row', { name: new RegExp(name) })).toHaveCount(0);
  await page.getByLabel('Show', { exact: true }).selectOption('All not started yet');
  await page.getByLabel('Same process and stock').selectOption({ label: await page.getByRole('option', { name: /^Laser cutting · 3 mm sheet/ }).innerText() });
  for (const name of names) await expect(page.getByRole('row', { name: new RegExp(name) })).toBeVisible();
  await shot(page, 'plan-together-desktop');

  await page.goto('/');
  await page.getByRole('link', { name: /Work orders.*assigned to you/ }).first().click();
  await expect(page.getByRole('link', { name: /^My work/ })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('row', { name: new RegExp(names[0]!) }).getByRole('button', { name: 'Start work' })).toBeVisible();
  await shot(page, 'mine-desktop');
  await page.goto('/work-orders/orders');
  await expect(page.getByRole('row', { name: /Review/ }).first()).toBeVisible();
  await shot(page, 'orders-desktop');
  // A phone.
  await page.setViewportSize({ width: 412, height: 839 });
  for (const view of ['mine', 'plan']) {
    await page.goto(`/work-orders?view=${view}&assigned=true`);
    await expect(page.getByRole('main').getByRole('link', { name: /^WO-/ }).first()).toBeVisible();
    await shot(page, `${view}-phone`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('what someone made waits for inspection in a list of its own', async ({ page, request }) => {
  await signIn(page, 'ada');
  const api = await apiOf(page, request, WORK_ORDERS_URL);
  const { items: processes } = await api<{ items: { id: string }[] }>('GET', '/workshops/main/processes');
  const name = unique('Spacer');
  const { workOrders: [w] } = await api<{ workOrders: { id: string; version: number }[] }>('POST', '/orders', { title: unique('Inspect'), items: [{ part: { name }, quantity: 2, processId: processes[0]!.id }] });
  await api('POST', `/work-orders/${w!.id}/accept`, {}, w!.version);
  await api('POST', `/work-orders/${w!.id}/records`, { kind: 'production', quantity: 2 });
  await page.goto('/work-orders?view=inspect');
  const row = page.getByRole('row', { name: new RegExp(name) });
  await expect(row).toBeVisible();
  await shot(page, 'inspect-list-desktop');
  await row.getByRole('button', { name: 'Report inspection' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Passed').fill('2');
  await dialog.getByRole('button', { name: 'Report inspection' }).click();
  await expect(row).toHaveCount(0);
});

test('one who makes and inspects can go on making while parts await inspection', async ({ page, request }) => {
  await signIn(page, 'ada');
  const api = await apiOf(page, request, WORK_ORDERS_URL);
  const { sub } = await api<{ sub: string }>('GET', '/me');
  const { items: processes } = await api<{ items: { id: string }[] }>('GET', '/workshops/main/processes');
  const name = unique('Bracket');
  const { workOrders: [w] } = await api<{ workOrders: { id: string; version: number }[] }>('POST', '/orders', { title: unique('Both'), items: [{ part: { name }, quantity: 2, processId: processes[0]!.id }] });
  await api('POST', `/work-orders/${w!.id}/accept`, { assigneeId: sub }, w!.version);
  await page.goto('/work-orders?view=mine');
  const row = page.getByRole('row', { name: new RegExp(name) });
  await api('POST', `/work-orders/${w!.id}/records`, { kind: 'production', quantity: 1 });
  await page.reload();
  await expect(row.getByRole('button', { name: 'Report inspection' })).toBeVisible();
  await shot(page, 'make-and-inspect-desktop');
  await row.getByRole('button', { name: 'Report production' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Parts made')).toHaveValue('1');
  await dialog.getByRole('button', { name: 'Report production' }).click();
  // All are made: only the inspection is left.
  await expect(row.getByRole('button', { name: 'Report production' })).toHaveCount(0);
  await expect(row.getByRole('button', { name: 'Report inspection' })).toBeVisible();
});

test('stock comes from the parts catalog, and an assignee without the role is told so', async ({ page, request, browser }) => {
  await signIn(page, 'eva');
  const eva = await apiOf(page, request, WORK_ORDERS_URL);
  const { sub } = await eva<{ sub: string }>('GET', '/me');
  await page.goto('/work-orders/new');
  await page.getByLabel('Title').fill(unique('Catalog'));
  await page.getByLabel('Project').selectOption('Not in a project');
  const name = unique('Cover');
  await page.getByLabel('Part name').fill(name);
  await page.getByRole('combobox', { name: 'Stock', exact: true }).fill('PC sheet');
  await page.getByRole('option', { name: /PC sheet 3 mm/ }).click();
  await shot(page, 'new-catalog-desktop');
  await page.getByRole('button', { name: 'Submit' }).click();
  await page.getByRole('link', { name: new RegExp(name) }).click();
  await expect(page.getByText('PC sheet 3 mm')).toBeVisible();
  const id = page.url().split('/').pop()!;

  const manager = await browser.newPage();
  await signIn(manager, 'ada');
  const ada = await apiOf(manager, request, WORK_ORDERS_URL);
  const { version } = await ada<{ version: number }>('GET', `/work-orders/${id}`);
  await ada('POST', `/work-orders/${id}/accept`, { assigneeId: sub }, version);
  await manager.close();

  await page.goto(`/work-orders/${id}`);
  await expect(page.getByText(/take the Maker role/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start work' })).toHaveCount(0);
  await shot(page, 'needs-maker-desktop');
});

test('someone without a role orders and cancels, but manages nothing', async ({ page }) => {
  await signIn(page, 'eva');
  await page.goto('/work-orders/new');
  await page.getByLabel('Title').fill(unique('Bracket'));
  await page.getByLabel('Project').selectOption('Not in a project');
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
    await page.getByLabel('Project').selectOption('Not in a project');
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
  test('the outsource pages fit', async ({ page, request }) => {
    const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await signIn(page, 'ada');
    const api = await apiOf(page, request, WORK_ORDERS_URL);
    const { items: processes } = await api<{ items: { id: string }[] }>('GET', '/workshops/main/processes');
    const { workOrders: [w] } = await api<{ workOrders: { id: string; no: number; version: number }[] }>('POST', '/orders', {
      title: unique('Phone'), items: [{ part: { name: 'Bearing block' }, quantity: 3, processId: processes[0]!.id }],
    });
    await api('POST', `/work-orders/${w!.id}/accept`, {}, w!.version);
    await page.goto('/work-orders/outsource/new');
    await expect(page.getByRole('link', { name: `WO-${w!.no} Bearing block` })).toBeVisible();
    await shot(page, 'outsource-new-phone');
    await fits();
    const job = await api<{ id: string }>('POST', '/outsource-jobs', { vendor: { name: unique('Phone vendor') }, workOrderIds: [w!.id], expectedAt: '2025-01-05' });
    await page.goto('/work-orders/outsource');
    await expect(page.getByRole('link', { name: /Phone vendor/ }).first()).toBeVisible();
    await shot(page, 'outsource-list-phone');
    await fits();
    await page.goto(`/work-orders/outsource/${job.id}`);
    await expect(page.getByRole('button', { name: 'Next: Design sent' })).toBeVisible();
    await shot(page, 'outsource-one-phone');
    await fits();
    await page.getByRole('button', { name: 'Other stage' }).click();
    await page.getByRole('menuitem', { name: 'Confirmed' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Confirm job' }).click();
    await page.getByRole('button', { name: 'Receive parts' }).click();
    await expect(page.getByRole('dialog').getByLabel('Received')).toHaveValue('3');
    await shot(page, 'outsource-receive-phone');
  });
});

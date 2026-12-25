import { expect, test } from '@playwright/test';
import { fillLogin, signIn } from './support/app';

test('an anonymous visitor reads a public project without changing it', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Find by part number').fill('AB-DEMO-P-0201');
  await page.getByRole('button', { name: 'Find' }).click();
  await expect(page).toHaveURL('/projects/ab/demo/parts/P-0201');
  await expect(page.getByRole('heading', { name: 'Gear 20T' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to all parts' }).click();
  await expect(page.getByRole('link', { name: 'Frame weldment' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New item' })).toHaveCount(0);
});

test('a private page sends to sign-in and comes back', async ({ page }) => {
  await page.goto('/projects/ab/26/parts');
  await fillLogin(page, 'eva');
  await expect(page).toHaveURL('/projects/ab/26/parts');
  await expect(page.getByRole('heading', { name: 'Robot 26' })).toBeVisible();
  // The tokens survive a reload.
  await page.reload();
  await expect(page.getByRole('button', { name: 'New item' })).toBeVisible();
});

test('signing out returns to the anonymous home page', async ({ page }) => {
  await signIn(page, 'eva');
  await page.getByRole('button', { name: 'Eva Editor' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page.getByText('Sign in to see your projects')).toBeVisible();
});

test('an expired token is renewed without the user noticing', async ({ page }) => {
  await signIn(page, 'eva');
  await expect(page.getByRole('link', { name: 'Robot 26' })).toBeVisible();
  let refused = 0;
  await page.route('**/api/v1/projects/ab/26', async (route) => {
    if (route.request().method() === 'GET' && refused++ === 0) {
      return route.fulfill({ status: 401, headers: { 'Access-Control-Allow-Origin': '*' }, json: { error: { code: 'unauthenticated', message: 'expired' } } });
    }
    return route.continue();
  });
  const renewed = page.waitForRequest((r) => r.url().endsWith('/token') && (r.postData() ?? '').includes('grant_type=refresh_token'));
  await page.getByRole('link', { name: 'Robot 26' }).click();
  await renewed;
  await expect(page.getByRole('heading', { name: 'Robot 26' })).toBeVisible();
});

test('a user without any role sees the no-access page', async ({ page }) => {
  await signIn(page, 'nora');
  await expect(page.getByRole('main').getByRole('button', { name: 'Sign out' })).toBeVisible();
});

test('a new tab signs in with the existing Keycloak session and keeps the original route', async ({ page, context }) => {
  await signIn(page, 'eva');
  const tab = await context.newPage();
  await tab.goto('/?from=portal#projects');
  await expect(tab.getByRole('button', { name: 'Eva Editor' })).toBeVisible();
  await expect(tab).toHaveURL('/?from=portal#projects');
});

test('a tab without SSO checks only once and stays anonymous', async ({ page }) => {
  let checks = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).searchParams.get('prompt') === 'none') checks++;
  });
  await page.goto('/?from=portal#projects');
  await expect(page.getByText('Sign in to see your projects')).toBeVisible();
  await expect(page).toHaveURL('/?from=portal#projects');
  await page.reload();
  await expect(page.getByText('Sign in to see your projects')).toBeVisible();
  expect(checks).toBe(1);
});

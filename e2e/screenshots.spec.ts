import { devices, test, type Page } from '@playwright/test';
import { signIn } from './support/app';

// Saves every page to e2e/screenshots/ to be looked at; it checks nothing itself.
const pages: [name: string, path: string, ready: string][] = [
  ['home', '/', 'Robot 26'],
  ['org', '/orgs/ab', 'Robot 26'],
  ['parts', '/projects/ab/demo/parts', 'Gear 20T'],
  ['assembly', '/projects/ab/demo/parts/A-0100', 'Frame weldment'],
  ['part', '/projects/ab/demo/parts/P-0201', 'Gear 20T'],
];

async function shoot(page: Page, size: string) {
  await page.goto('/');
  // A new tab first goes to Keycloak and back, to look for a session.
  await page.getByRole('banner').getByRole('button', { name: 'Sign in' }).waitFor();
  await page.screenshot({ path: `e2e/screenshots/anonymous-${size}.png`, animations: 'disabled' });
  await signIn(page, 'ada');
  for (const [name, path, ready] of pages) {
    await page.goto(path);
    await page.getByText(ready).first().waitFor();
    await page.screenshot({ path: `e2e/screenshots/${name}-${size}.png`, fullPage: true });
  }
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Revision').waitFor();
  await page.screenshot({ path: `e2e/screenshots/edit-${size}.png`, animations: 'disabled' });
}

test('desktop', ({ page }) => shoot(page, 'desktop'));

test.describe('phone', () => {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices['Pixel 7'];
  test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, locale: 'zh-TW' });
  test('phone', async ({ page }) => {
    // The sign-in helper and the names above are English; only this run's layout matters.
    await page.addInitScript(() => localStorage.setItem('botyard.language', 'en'));
    await shoot(page, 'phone');
  });
});

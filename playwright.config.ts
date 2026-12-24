import { defineConfig, devices } from '@playwright/test';
import { WEB_URL } from './e2e/support/env';

/**
 * End-to-end tests against the environment in e2e/docker-compose.yml. `npm run e2e` assumes it is up;
 * `npm run e2e:ci` brings it up, runs and tears it down.
 */
export default defineConfig({
  testDir: './e2e',
  // Every test makes its own data, so they can run side by side. They share users, but not sessions.
  workers: process.env.CI ? 2 : 4,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }], ['github']] : [['list']],
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: WEB_URL,
    locale: 'en-US',
    timezoneId: 'UTC',
    actionTimeout: 10_000,
    trace: 'retain-on-failure',
    // The issuer is http://keycloak:28180 for part-numbers (Docker DNS) and for the browser alike.
    launchOptions: { args: ['--host-resolver-rules=MAP keycloak 127.0.0.1'] },
  },
  projects: [
    { name: 'setup', testMatch: /setup\.ts$/, testIgnore: /global-setup/, use: { ...devices['Desktop Chrome'] } },
    { name: 'desktop', testMatch: /\.spec\.ts$/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'] } },
  ],
});

import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { API_URL, PASSWORD, users, type UserKey } from './env';

/** Fills in the Keycloak form the browser was redirected to. */
export async function fillLogin(page: Page, user: UserKey): Promise<void> {
  await expect(page).toHaveURL(/^http:\/\/keycloak:28180\//);
  await page.getByLabel('Username or email').fill(user);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page.getByRole('button', { name: users[user] })).toBeVisible();
}

/** Signs in with the header's button, from the home page. */
export async function signIn(page: Page, user: UserKey): Promise<void> {
  await page.goto('/');
  await page.getByRole('banner').getByRole('button', { name: 'Sign in' }).click();
  await fillLogin(page, user);
}

/** An API client with the token the signed-in page holds. */
export async function apiOf(page: Page, request: APIRequestContext, baseUrl = API_URL) {
  const token = await page.evaluate(() => {
    const key = Object.keys(sessionStorage).find((k) => k.startsWith('oidc.user:'))!;
    return (JSON.parse(sessionStorage.getItem(key)!) as { access_token: string }).access_token;
  });
  return async <T>(method: string, path: string, data?: unknown, ifMatch?: number): Promise<T> => {
    const res = await request.fetch(`${baseUrl}${path}`, {
      method, data, headers: { Authorization: `Bearer ${token}`, ...(ifMatch ? { 'If-Match': `"${ifMatch}"` } : {}) },
    });
    // 409 key_taken, process_exists: the environment was seeded by an earlier run.
    expect(res.ok() || res.status() === 409, `${method} ${path}: ${res.status()} ${await res.text()}`).toBe(true);
    return (await res.json()) as T;
  };
}

export interface ApiItem { id: string; code: string; version: number }
export type Api = Awaited<ReturnType<typeof apiOf>>;

/** A name no earlier run used. */
export const unique = (name: string) => `${name} ${Date.now().toString(36)}`;

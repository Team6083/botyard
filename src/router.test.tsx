import { fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CurrentSession } from './auth/useSession';
import i18n from './i18n';
import { toBasename } from './router';
import { apiError, renderApp } from './test/renderApp';

const session = vi.hoisted(() => ({ user: null as CurrentSession['user'], signIn: vi.fn(), signOut: vi.fn() }));
vi.mock('./auth/useSession', async (original) => ({ ...(await original<typeof import('./auth/useSession')>()), useSession: () => session }));
vi.mock('./config', async (original) => ({
  ...(await original<typeof import('./config')>()),
  useRuntimeConfig: () => ({ orgName: 'Example Robotics Club' }),
}));

beforeAll(() => i18n.changeLanguage('en'));
afterEach(() => {
  session.user = null;
  vi.unstubAllGlobals();
});

const org = { id: 'o1', key: 'ab', name: 'Alpha Bots' };
const project = { id: 'p1', orgKey: 'ab', orgName: 'Alpha Bots', key: '26', name: 'Robot 26', prefix: 'ab-26', visibility: 'private', myScopes: ['numbering:view'] };

describe('home', () => {
  it('asks an anonymous visitor to sign in and calls no API', async () => {
    renderApp('/', {});
    expect(await screen.findByText(i18n.t('projects:signIn.title'))).toBeTruthy();
    expect(screen.getByLabelText(i18n.t('projects:search.label'))).toBeTruthy();
    expect(screen.getAllByText('Example Robotics Club').length).toBeGreaterThan(0);
  });
  it('lists projects of every page under their organization', async () => {
    session.user = { name: 'Eva' } as CurrentSession['user'];
    renderApp('/', {
      'GET /orgs': () => [200, { items: [org] }],
      'GET /projects': (r) => (new URL(r.url).searchParams.get('cursor') ? [200, { items: [{ ...project, id: 'p2', key: '27', name: 'Robot 27' }] }] : [200, { items: [project], nextCursor: 'c' }]),
    });
    expect((await screen.findAllByRole('link', { name: 'Robot 26' }))[0]!.getAttribute('href')).toBe('/projects/ab/26');
    expect(screen.getAllByRole('link', { name: 'Robot 27' }).length).toBeGreaterThan(0);
  });
  it('shows the shared no-access page for missing_role', async () => {
    session.user = { name: 'Nora' } as CurrentSession['user'];
    renderApp('/', { 'GET /orgs': () => apiError(403, 'missing_role'), 'GET /projects': () => apiError(403, 'missing_role') });
    expect(await screen.findByRole('button', { name: i18n.t('auth.signOut') })).toBeTruthy();
  });
});

describe('build info', () => {
  it('lists the build of the API next to the one of this app', async () => {
    session.user = { name: 'Eva' } as CurrentSession['user'];
    renderApp('/', { 'GET /orgs': () => [200, { items: [org] }], 'GET /projects': () => [200, { items: [project] }] });
    await screen.findAllByRole('link', { name: 'Robot 26' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Build details' })[0]!);
    expect(await screen.findByText(i18n.t('app.partNumbersApi'))).toBeTruthy();
    expect(screen.getByText('1.2.3')).toBeTruthy();
    expect(screen.getByText('fedcba9')).toBeTruthy();
  });
});

describe('unknown pages', () => {
  it.each([['/nope', {}], ['/projects/ab/99', { 'GET /projects/ab/99': () => apiError(404, 'not_found') }]])('%s shows not found', async (path, handlers) => {
    renderApp(path, handlers);
    expect(await screen.findByText(i18n.t('notFound.body'))).toBeTruthy();
  });
});

describe('toBasename', () => {
  it('drops the trailing slash', () => {
    expect(toBasename('/')).toBe('/');
    expect(toBasename('/sub/')).toBe('/sub');
  });
});

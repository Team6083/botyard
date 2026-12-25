import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { CurrentSession } from '../../auth/useSession';
import i18n from '../../i18n';
import { renderApp } from '../../test/renderApp';
import { ASSEMBLY_SIDEBAR_KEY } from './useSidebarPin';

const session = vi.hoisted(() => ({ user: null as CurrentSession['user'], signIn: vi.fn(), signOut: vi.fn() }));
vi.mock('../../auth/useSession', async (original) => ({ ...(await original<typeof import('../../auth/useSession')>()), useSession: () => session }));
vi.mock('../../config', async (original) => ({ ...(await original<typeof import('../../config')>()), useRuntimeConfig: () => ({}) }));

const t = (key: string, o: Record<string, string> = {}) => i18n.t(key, { ns: 'bom', ...o });
const BOM = '/projects/ab/26/bom';
const item = (id: string, parentId: string | null, code: string, name: string) => ({ id, parentId, type: 'assembly', code, name, partNumber: `AB-26-${code}`, status: 'active' });
const items = [item('top', null, 'A-0000', 'Robot'), item('drive', 'top', 'A-0100', 'Drivetrain'), item('gear', 'drive', 'A-0110', 'Gearbox'), item('arm', 'top', 'A-0200', 'Arm')];
const line = { id: 'l', parentItemId: 'gear', childKind: 'custom', childId: 'c', child: { name: 'Bolt', status: 'active' }, quantity: 1, note: '', problems: ['child_inactive'], version: 1 };

const show = (path = BOM) => {
  renderApp(path, {
    'GET /projects/ab/26': () => [200, { id: 'p', orgKey: 'ab', orgName: 'Alpha', orgStatus: 'active', key: '26', name: 'Robot 26', prefix: 'AB-26', visibility: 'public', myScopes: ['numbering:view', 'bom:view'] }],
    'GET /projects/ab/26/items': () => [200, { items }],
    [`GET ${BOM}`]: () => [200, { version: 1, lineCount: 1, problems: [] }],
    [`GET ${BOM}/lines`]: () => [200, { items: [line] }],
  });
  return screen.findByRole('table');
};
const nav = () => within(screen.getByRole('navigation', { name: t('assemblies') }));
const names = () => nav().getAllByRole('link').map((a) => a.querySelector('span')!.textContent);
const unpin = () => screen.queryByRole('button', { name: t('unpinAssemblies') });
// The drawer's button has the same name, and shows in jsdom, which has no layout.
const rail = () => screen.getAllByRole('button', { name: t('assemblies') }).find((b) => b.hasAttribute('aria-controls') && b.closest('[data-rail]'))!;
const isOpen = () => rail().getAttribute('aria-expanded') === 'true';
const panel = () => document.getElementById(rail().getAttribute('aria-controls')!)!;
const mouse = { pointerType: 'mouse' };
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(() => window.localStorage.clear());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('folds a branch, still says that something in it has a problem, and unfolds it for a chosen assembly', async () => {
  await show();
  expect(names()).toEqual(['Robot', 'Drivetrain', 'Gearbox', 'Arm']);
  const drive = () => nav().getByRole('link', { name: /Drivetrain/ });
  expect(within(drive()).queryByLabelText(t('hasProblems'))).toBeNull();
  fireEvent.click(nav().getByRole('button', { name: t('parts:collapse', { name: 'Drivetrain' }) }));
  expect(names()).toEqual(['Robot', 'Drivetrain', 'Arm']);
  expect(within(drive()).getByLabelText(t('hasProblems'))).toBeTruthy();

  // Folded or not, a search finds it; choosing it unfolds what is above it.
  fireEvent.change(nav().getByRole('searchbox'), { target: { value: 'a-0110' } });
  expect(names()).toEqual(['Robot', 'Drivetrain', 'Gearbox']);
  fireEvent.click(nav().getByRole('link', { name: /Gearbox/ }));
  await screen.findByRole('heading', { name: 'Gearbox' });
  fireEvent.change(nav().getByRole('searchbox'), { target: { value: '' } });
  expect(names()).toEqual(['Robot', 'Drivetrain', 'Gearbox', 'Arm']);
});

it('says when the search finds nothing', async () => {
  await show();
  fireEvent.change(nav().getByRole('searchbox'), { target: { value: 'zzz' } });
  expect(nav().getByRole('status').textContent).toBe(i18n.t('noMatches'));
});

it('collapses to a rail, remembers it, keeps what was folded, and docks again', async () => {
  await show();
  fireEvent.click(nav().getByRole('button', { name: t('parts:collapse', { name: 'Drivetrain' }) }));
  fireEvent.click(unpin()!);
  expect(unpin()).toBeNull();
  expect(isOpen()).toBe(false);
  expect(document.activeElement).toBe(rail());
  expect(window.localStorage.getItem(ASSEMBLY_SIDEBAR_KEY)).toBe('unpinned');
  fireEvent.click(rail());
  expect(names()).toEqual(['Robot', 'Drivetrain', 'Arm']);
  fireEvent.click(screen.getByRole('button', { name: t('pinAssemblies') }));
  expect(document.activeElement).toBe(unpin());
  expect(window.localStorage.getItem(ASSEMBLY_SIDEBAR_KEY)).toBe('pinned');
});

it('opens the rail on hover after a delay, and closes it on leaving, Escape, a press outside or a choice', async () => {
  window.localStorage.setItem(ASSEMBLY_SIDEBAR_KEY, 'unpinned');
  await show();
  vi.useFakeTimers();
  const hover = () => {
    fireEvent.pointerOut(rail(), mouse);
    fireEvent.pointerOver(rail(), mouse);
  };
  hover();
  wait(119);
  expect(isOpen()).toBe(false);
  wait(1);
  expect(isOpen()).toBe(true);
  fireEvent.pointerOut(rail(), mouse);
  wait(300);
  expect(isOpen()).toBe(false);

  for (const close of [
    () => fireEvent.keyDown(document.body, { key: 'Escape' }),
    () => fireEvent.pointerDown(document.body),
    () => fireEvent.click(within(panel()).getByRole('link', { name: 'Arm' })),
  ]) {
    hover();
    wait(200);
    expect(isOpen()).toBe(true);
    close();
    expect(isOpen()).toBe(false);
  }
  vi.useRealTimers();
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Arm' })).toBeTruthy());
});

it('is pinned, and still collapses, without storage', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });
  await show();
  fireEvent.click(unpin()!);
  expect(unpin()).toBeNull();
});

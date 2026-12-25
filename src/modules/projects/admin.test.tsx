import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Scope } from '../../api/part-numbers/client';
import type { CurrentSession } from '../../auth/useSession';
import i18n from '../../i18n';
import { apiError, renderApp, type Handlers } from '../../test/renderApp';

const session = vi.hoisted(() => ({ user: null as CurrentSession['user'], signIn: vi.fn(), signOut: vi.fn() }));
vi.mock('../../auth/useSession', async (original) => ({ ...(await original<typeof import('../../auth/useSession')>()), useSession: () => session }));
vi.mock('../../config', async (original) => ({ ...(await original<typeof import('../../config')>()), useRuntimeConfig: () => ({}) }));

beforeAll(() => i18n.changeLanguage('en'));
afterEach(() => vi.unstubAllGlobals());

const t = (key: string, o: Record<string, string | number> = {}) => i18n.t(`projects:${key}`, o);
const P = '/projects/ab/26';
const SETTINGS = `${P}/settings`;
let project: Record<string, unknown>;
let isAdmin: boolean;
let org: Record<string, unknown>;
beforeEach(() => {
  session.user = { name: 'Eva' } as CurrentSession['user'];
  isAdmin = false;
  org = { id: 'o', key: 'ab', name: 'Alpha', prefix: 'AB', status: 'active', archivedAt: null, myRole: null, version: 1 };
  project = { id: 'p', orgKey: 'ab', orgName: 'Alpha', orgStatus: 'active', key: '26', name: 'Robot 26', prefix: 'ab-26', previousPrefixes: [], visibility: 'private', myScopes: ['numbering:view', 'numbering:edit', 'numbering:admin'] satisfies Scope[], version: 4 };
});
const binding = { id: 'b1', scopeType: 'project', scopeKey: 'ab/26', subjectType: 'group', subject: '/robotics/mech', subjectDisplay: '/robotics/mech', role: 'editor', createdBy: { id: 'u', name: 'Ada' }, version: 2 };
const handlers = (more: Handlers = {}): Handlers => ({
  'GET /me': () => [200, { sub: 'u', name: 'Eva', email: '', roles: [], isAdmin, allowed: true }],
  [`GET ${P}`]: () => [200, project],
  [`GET ${P}/items`]: () => [200, { items: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }],
  [`GET ${P}/bindings`]: () => [200, { items: [binding] }],
  'GET /orgs/ab': () => [200, org],
  'GET /orgs/ab/bindings': () => [200, { items: [] }],
  'GET /projects': () => [200, { items: [project] }],
  'GET /materials': () => [200, { items: [{ id: 'm', name: 'Aluminium', status: 'active', sortOrder: 0, version: 7 }] }],
  ...more,
});
const dialog = async () => within(await screen.findByRole('dialog'));
/** jsdom runs no closing animation, so a closed dialog stays in the page. */
const closed = () => waitFor(() => expect(document.querySelector('[role="dialog"][data-state="open"]')).toBeNull());
const type = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });

describe('what is shown', () => {
  it('hides the settings from an editor, also by URL', async () => {
    project.myScopes = ['numbering:view', 'numbering:edit'];
    renderApp(SETTINGS, handlers());
    expect(await screen.findByText(i18n.t('notFound.title'))).toBeTruthy();
    expect(screen.queryByRole('tab', { name: t('settings') })).toBeNull();
  });
  it('gives a project admin everything but the prefix and the admin area', async () => {
    renderApp(SETTINGS, handlers());
    expect(await screen.findByRole('button', { name: t('addAccess') })).toBeTruthy();
    expect(screen.getByRole('tab', { name: t('settings') })).toBeTruthy();
    expect(screen.queryByRole('button', { name: t('changePrefix') })).toBeNull();
    expect(screen.queryByRole('link', { name: i18n.t('admin:nav') })).toBeNull();
  });
  it('shows an organization without its access list to people who only see a project of it', async () => {
    renderApp('/orgs/ab', handlers());
    expect(await screen.findByRole('heading', { name: 'Alpha' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: t('newProject') })).toBeNull();
    expect(screen.queryByText(t('access'))).toBeNull();
  });
  it('keeps the materials from everyone but server admins', async () => {
    renderApp('/admin/materials', handlers());
    expect(await screen.findByText(i18n.t('notFound.title'))).toBeTruthy();
  });
});

describe('changing the prefix', () => {
  const sent: unknown[] = [];
  beforeEach(() => {
    isAdmin = true;
    sent.length = 0;
  });
  const open = async (answer: Handlers[string]) => {
    renderApp(SETTINGS, handlers({
      [`POST ${P}/prefix`]: async (r) => {
        sent.push({ match: r.headers.get('If-Match'), body: await r.clone().json() });
        return answer(r);
      },
    }));
    fireEvent.click(await screen.findByRole('button', { name: t('changePrefix') }));
    const d = await dialog();
    await d.findByText(new RegExp('3 items'));
    return d;
  };
  const fill = (d: Awaited<ReturnType<typeof dialog>>, prefix: string, confirm: string) => {
    type(d.getByLabelText(new RegExp(`^${t('newPrefix')}`)), prefix);
    type(d.getByLabelText(/^Type the current prefix/), confirm);
    fireEvent.click(d.getByRole('button', { name: t('changePrefix') }));
  };
  it('needs the current prefix typed in', async () => {
    const d = await open(() => [200, {}]);
    fill(d, 'team-26', 'ab-27');
    expect(await d.findByText(t('confirmMismatch'))).toBeTruthy();
    expect(sent).toEqual([]);
  });
  it('sends both with the version and says what a taken prefix means', async () => {
    const d = await open(() => apiError(409, 'prefix_taken'));
    fill(d, 'team-26', 'ab-26');
    expect(await d.findByText(i18n.t('errors.prefix_taken'))).toBeTruthy();
    expect(sent).toEqual([{ match: '"4"', body: { prefix: 'team-26', confirmPrefix: 'ab-26' } }]);
  });
});

describe('access', () => {
  it('shows people by their current name claims, in the table and in the search', async () => {
    const profile = { name: '怡君 林', given_name: '怡君', family_name: '林' };
    renderApp(SETTINGS, handlers({
      [`GET ${P}/bindings`]: () => [200, { items: [{ ...binding, subjectType: 'user', subject: 'sub-lin', subjectDisplay: '怡君 林', subjectProfile: profile, createdBy: { id: 'u', name: 'Old name', profile: { name: 'Ada' } } }] }],
      'GET /users': () => [200, { items: [{ id: 'sub-lin', name: '怡君 林', email: 'lin@example.org', profile }] }],
    }));
    const row = (await screen.findByText('林怡君')).closest('tr')!;
    expect(row.textContent).toContain('Ada');
    expect(row.textContent).not.toContain('Old name');
    fireEvent.click(screen.getByRole('button', { name: t('addAccess') }));
    const box = (await dialog()).getByRole('combobox', { name: new RegExp(`^${t('person')}`) });
    fireEvent.focus(box);
    fireEvent.click(box);
    type(box, '林怡君');
    expect(await screen.findByRole('option', { name: /林怡君/ })).toBeTruthy();
  });
  it('adds a person found by the server search', async () => {
    const queries: (string | null)[] = [];
    let body: unknown;
    renderApp(SETTINGS, handlers({
      'GET /users': (r) => {
        const q = new URL(r.url).searchParams.get('query');
        queries.push(q);
        return [200, { items: q ? [{ id: 'sub-nora', name: 'Nora Lin', email: 'nora@example.org' }] : [] }];
      },
      [`POST ${P}/bindings`]: async (r) => {
        body = await r.json();
        return [201, binding];
      },
    }));
    fireEvent.click(await screen.findByRole('button', { name: t('addAccess') }));
    const d = await dialog();
    const box = d.getByRole('combobox', { name: new RegExp(`^${t('person')}`) });
    fireEvent.focus(box);
    fireEvent.click(box);
    type(box, 'nora');
    const option = await screen.findByRole('option', { name: /Nora Lin/ });
    fireEvent.pointerMove(option, { pointerType: 'mouse' });
    fireEvent.click(option);
    await waitFor(() => expect(box).toHaveProperty('value', 'Nora Lin'));
    fireEvent.click(d.getByRole('button', { name: i18n.t('actions.add') }));
    await waitFor(() => expect(body).toEqual({ subjectType: 'user', subject: 'sub-nora', role: 'viewer' }));
    expect(queries).toContain('nora');
  });
  it('wants the full path of a group', async () => {
    renderApp(SETTINGS, handlers({ 'GET /users': () => [200, { items: [] }] }));
    fireEvent.click(await screen.findByRole('button', { name: t('addAccess') }));
    const d = await dialog();
    fireEvent.change(d.getByLabelText(t('subject.label')), { target: { value: 'group' } });
    type(d.getByRole('textbox', { name: new RegExp(`^${t('subject.group')}`) }), 'mech');
    fireEvent.click(d.getByRole('button', { name: i18n.t('actions.add') }));
    expect(await d.findByText(t('groupInvalid'))).toBeTruthy();
  });
});

it('leaves an unchanged visibility out, and explains a refused public', async () => {
  const bodies: unknown[] = [];
  renderApp(SETTINGS, handlers({
    [`PATCH ${P}`]: async (r) => {
      bodies.push(await r.json());
      return bodies.length === 1 ? apiError(400, 'invalid_request', { fields: [{ field: 'visibility', code: 'invalid' }] }) : [200, project];
    },
  }));
  fireEvent.click(await screen.findByRole('button', { name: i18n.t('actions.edit') }));
  const d = await dialog();
  const visibility = d.getByLabelText(t('visibility.label'));
  fireEvent.change(visibility, { target: { value: 'public' } });
  fireEvent.click(d.getByRole('button', { name: i18n.t('actions.save') }));
  expect(await d.findByText(t('publicRefused'))).toBeTruthy();
  fireEvent.change(visibility, { target: { value: 'private' } });
  fireEvent.click(d.getByRole('button', { name: i18n.t('actions.save') }));
  await waitFor(() => expect(bodies).toEqual([{ name: 'Robot 26', visibility: 'public' }, { name: 'Robot 26' }]));
});

it('retires a material with its version', async () => {
  isAdmin = true;
  let sent: unknown;
  renderApp('/admin/materials', handlers({
    'PATCH /materials/m': async (r) => {
      sent = { match: r.headers.get('If-Match'), body: await r.json() };
      return [200, {}];
    },
  }));
  fireEvent.click(within(await screen.findByRole('table')).getByRole('button', { name: /actions/i }));
  fireEvent.click(await screen.findByRole('menuitem', { name: i18n.t('actions.edit') }));
  const d = await dialog();
  fireEvent.change(d.getByLabelText(i18n.t('admin:status.label')), { target: { value: 'retired' } });
  fireEvent.click(d.getByRole('button', { name: i18n.t('actions.save') }));
  await waitFor(() => expect(sent).toEqual({ match: '"7"', body: { name: 'Aluminium', status: 'retired', sortOrder: 0 } }));
});

describe('an organization', () => {
  beforeEach(() => {
    isAdmin = true;
    org.myRole = 'admin';
  });
  it('changes its prefix, which new projects start with in uppercase', async () => {
    let sent: unknown;
    renderApp('/orgs/ab', handlers({
      'PATCH /orgs/ab': async (r) => {
        sent = { match: r.headers.get('If-Match'), body: await r.json() };
        org = { ...org, prefix: '6083', version: 2 };
        return [200, org];
      },
    }));
    fireEvent.click(await screen.findByRole('button', { name: i18n.t('actions.edit') }));
    const d = await dialog();
    const prefix = d.getByLabelText(new RegExp(`^${t('prefix')}`));
    type(prefix, 'a--b');
    fireEvent.click(d.getByRole('button', { name: i18n.t('actions.save') }));
    expect(await d.findByText(t('orgPrefixInvalid'))).toBeTruthy();
    type(prefix, '6083');
    fireEvent.click(d.getByRole('button', { name: i18n.t('actions.save') }));
    await waitFor(() => expect(sent).toEqual({ match: '"1"', body: { name: 'Alpha', prefix: '6083' } }));
    await closed();
    fireEvent.click(screen.getByRole('button', { name: t('newProject'), hidden: true }));
    const p = within(await screen.findByRole('dialog', { name: t('newProject') }));
    type(p.getByLabelText(new RegExp(`^${t('key')}`)), '26a');
    expect(await p.findByText(t('projectKeyHelp', { prefix: '6083-26A' }))).toBeTruthy();
  });
  it('is created without a prefix when none was typed', async () => {
    let sent: unknown;
    renderApp('/', handlers({
      'GET /orgs': () => [200, { items: [org] }],
      'POST /orgs': async (r) => {
        sent = await r.json();
        return [201, org];
      },
    }));
    fireEvent.click(await screen.findByRole('button', { name: t('newOrg') }));
    const d = await dialog();
    type(d.getByLabelText(new RegExp(`^${t('name')}`)), 'Alpha');
    type(d.getByLabelText(new RegExp(`^${t('key')}`)), 'ab');
    fireEvent.click(d.getByRole('button', { name: i18n.t('actions.add') }));
    await waitFor(() => expect(sent).toEqual({ name: 'Alpha', key: 'ab' }));
  });
  it('is archived with its version, and then offers nothing but unarchiving', async () => {
    let match: string | null = null;
    renderApp('/orgs/ab', handlers({
      'GET /orgs/ab/bindings': () => [200, { items: [binding] }],
      'POST /orgs/ab/archive': (r) => {
        match = r.headers.get('If-Match');
        org = { ...org, status: 'archived', archivedAt: '2026-01-02T00:00:00Z', version: 2 };
        return [200, org];
      },
    }));
    fireEvent.click(await screen.findByRole('button', { name: t('archive') }));
    fireEvent.click((await dialog()).getByRole('button', { name: t('archive') }));
    expect(await screen.findByRole('button', { name: t('unarchive') })).toBeTruthy();
    expect(match).toBe('"1"');
    await closed();
    expect((await screen.findAllByText('/robotics/mech')).length).toBeGreaterThan(0);
    for (const name of [i18n.t('actions.edit'), t('newProject'), t('addAccess'), /actions/i]) expect(screen.queryByRole('button', { name })).toBeNull();
  });
  it('cannot be archived by its own admin', async () => {
    isAdmin = false;
    renderApp('/orgs/ab', handlers());
    expect(await screen.findByRole('button', { name: t('newProject') })).toBeTruthy();
    expect(screen.queryByRole('button', { name: t('archive') })).toBeNull();
  });
  it('is marked on its projects while it is archived', async () => {
    project = { ...project, orgStatus: 'archived', myScopes: ['numbering:view'] };
    renderApp(`${P}/parts`, handlers());
    expect(await screen.findByText(t('orgArchived'))).toBeTruthy();
  });
});

it('keeps archived organizations off the home page until asked', async () => {
  renderApp('/', handlers({ 'GET /orgs': () => [200, { items: [{ ...org, id: 'old', key: 'old', name: 'Old team', status: 'archived' }, org] }] }));
  expect(await screen.findByRole('link', { name: 'Alpha' })).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Old team' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: t('showArchived', { count: 1 }) }));
  expect(screen.getByRole('link', { name: 'Old team' })).toBeTruthy();
});

it('asks for another key when the prefix of a new project is taken', async () => {
  org.myRole = 'admin';
  renderApp('/orgs/ab', handlers({ 'POST /orgs/ab/projects': () => apiError(409, 'prefix_taken') }));
  fireEvent.click(await screen.findByRole('button', { name: t('newProject') }));
  const d = await dialog();
  type(d.getByLabelText(new RegExp(`^${t('name')}`)), 'Robot');
  type(d.getByLabelText(new RegExp(`^${t('key')}`)), '27a');
  fireEvent.click(d.getByRole('button', { name: i18n.t('actions.add') }));
  const message = t('projectPrefixTaken', { prefix: 'AB-27A' });
  expect(await d.findByText(message)).toBeTruthy();
  type(d.getByLabelText(new RegExp(`^${t('key')}`)), '28');
  await waitFor(() => expect(d.queryByText(message)).toBeNull());
});

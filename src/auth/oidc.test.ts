import { UserManager } from 'oidc-client-ts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createUserManager, isSharedPath, returnToFromState } from './oidc';

describe('returnToFromState', () => {
  it.each([
    ['/projects/a/b?x=1#y', '/projects/a/b?x=1#y'],
    ['//evil.example', '/'],
    ['https://evil.example/', '/'],
    ['/\\evil.example', '/'],
    ['/auth/callback?code=1', '/'],
    [undefined, '/'],
    [42, '/'],
  ])('%j -> %s', (returnTo, want) => {
    expect(returnToFromState({ returnTo }, '/')).toBe(want);
  });
  it('stays inside the base path', () => {
    expect(returnToFromState({ returnTo: '/app/x' }, '/app/')).toBe('/app/x');
    expect(returnToFromState({ returnTo: '/other' }, '/app/')).toBe('/app/');
  });
});

describe('renewal', () => {
  afterEach(() => vi.restoreAllMocks());
  const manager = () =>
    createUserManager({
      apis: { partNumbers: { baseUrl: 'https://api.example.org' } },
      oidc: { authority: 'https://sso.example.org/realms/x', clientId: 'botyard-web', scope: 'openid' },
    });

  it('never falls back to an iframe without a refresh token', async () => {
    const parent = vi.spyOn(UserManager.prototype, 'signinSilent');
    await expect(manager().signinSilent()).rejects.toThrow(/refresh token/);
    expect(parent).not.toHaveBeenCalled();
  });
  it('uses a refresh token once for concurrent renewals', async () => {
    const m = manager();
    vi.spyOn(m, 'getUser').mockResolvedValue({ refresh_token: 'r' } as never);
    const parent = vi.spyOn(UserManager.prototype, 'signinSilent').mockResolvedValue(null);
    await Promise.all([m.signinSilent(), m.signinSilent()]);
    expect(parent).toHaveBeenCalledTimes(1);
    await m.signinSilent();
    expect(parent).toHaveBeenCalledTimes(2);
  });
});

it('knows the pages behind a share link', () => {
  expect(isSharedPath('/shared/bom-releases/x', '/')).toBe(true);
  expect(isSharedPath('/app/shared/bom-releases/x', '/app/')).toBe(true);
  expect(isSharedPath('/projects/ab/26', '/')).toBe(false);
});

import { describe, expect, it, vi } from 'vitest';
import { createSession } from './session';

function setup(route = '/here') {
  const manager = {
    getUser: vi.fn(async () => null),
    signinSilent: vi.fn(async () => null),
    signinRedirect: vi.fn(async () => undefined),
  };
  return { manager, session: createSession(manager, () => route) };
}

describe('session', () => {
  it('signs in and remembers the route, once for several failures', async () => {
    const { manager, session } = setup();
    await Promise.all([session.onUnauthenticated(), session.onUnauthenticated()]);
    expect(manager.signinRedirect).toHaveBeenCalledTimes(1);
    expect(manager.signinRedirect).toHaveBeenCalledWith({ state: { returnTo: '/here' } });
  });
  it('stops instead of redirecting when the first request after signing in is refused', async () => {
    const { manager, session } = setup();
    const seen = vi.fn();
    session.subscribe(seen);
    session.signedIn();
    await session.onUnauthenticated();
    expect(manager.signinRedirect).not.toHaveBeenCalled();
    expect(session.isRejected()).toBe(true);
    expect(seen).toHaveBeenCalled();
  });
  it('leaves a shared page alone, whatever the API says about the user', async () => {
    const { manager, session } = setup('/shared/bom-releases/x');
    await session.onUnauthenticated();
    session.signedIn();
    await session.onUnauthenticated();
    expect(manager.signinRedirect).not.toHaveBeenCalled();
    expect(session.isRejected()).toBe(false);
  });
  it('signs in again once the API has accepted a request', async () => {
    const { manager, session } = setup();
    session.signedIn();
    session.onAccepted();
    await session.onUnauthenticated();
    expect(manager.signinRedirect).toHaveBeenCalledTimes(1);
  });
});

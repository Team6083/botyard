import { describe, expect, it, vi } from 'vitest';
import { createSession } from './session';

function setup(route = '/here') {
  const manager = {
    getUser: vi.fn(async () => null),
    signinSilent: vi.fn(async () => null),
    signinRedirect: vi.fn(async () => undefined),
  };
  const session = createSession(manager, () => route);
  return { manager, session, api: session.api('partNumbers') };
}

describe('session', () => {
  it('signs in and remembers the route, once for several failures', async () => {
    const { manager, api } = setup();
    await Promise.all([api.onUnauthenticated(), api.onUnauthenticated()]);
    expect(manager.signinRedirect).toHaveBeenCalledTimes(1);
    expect(manager.signinRedirect).toHaveBeenCalledWith({ state: { returnTo: '/here' } });
  });
  it('stops instead of redirecting when the first request after signing in is refused', async () => {
    const { manager, session, api } = setup();
    const seen = vi.fn();
    session.subscribe(seen);
    session.signedIn();
    await api.onUnauthenticated();
    expect(manager.signinRedirect).not.toHaveBeenCalled();
    expect(session.isRejected('partNumbers')).toBe(true);
    expect(seen).toHaveBeenCalled();
  });
  it('leaves a shared page alone, whatever the API says about the user', async () => {
    const { manager, session, api } = setup('/shared/bom-releases/x');
    await api.onUnauthenticated();
    session.signedIn();
    await api.onUnauthenticated();
    expect(manager.signinRedirect).not.toHaveBeenCalled();
    expect(session.isRejected('partNumbers')).toBe(false);
  });
  it('signs in again once the API has accepted a request', async () => {
    const { manager, session, api } = setup();
    session.signedIn();
    api.onAccepted();
    await api.onUnauthenticated();
    expect(manager.signinRedirect).toHaveBeenCalledTimes(1);
  });
  it('stops for a backend that refuses the sign-in although another one accepts it', async () => {
    const { manager, session, api } = setup();
    session.signedIn();
    api.onAccepted();
    await session.api('workOrders').onUnauthenticated();
    expect(manager.signinRedirect).not.toHaveBeenCalled();
    expect(session.isRejected('workOrders')).toBe(true);
    expect(session.isRejected('partNumbers')).toBe(false);
  });
});

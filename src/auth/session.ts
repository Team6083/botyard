import type { UserManager } from 'oidc-client-ts';
import type { ApiAuth } from '../api/fetch';
import type { ServiceName } from '../configSchema';
import { currentRoute, isSharedPath, type SigninState } from './oidc';

type Manager = Pick<UserManager, 'getUser' | 'signinSilent' | 'signinRedirect'>;

export interface Session {
  /** What the client of one backend needs. Each backend decides for itself whether it takes the token. */
  api: (service: ServiceName) => ApiAuth;
  signIn: () => Promise<void>;
  /** The user just came back from signing in. */
  signedIn: () => void;
  /** This backend refused the token of a sign-in that had just finished; signing in again would only loop. */
  isRejected: (service: ServiceName) => boolean;
  subscribe: (listener: () => void) => () => void;
}

/** Glue between the UserManager and the API clients. */
export function createSession(manager: Manager, location: () => string = currentRoute): Session {
  // Whether the user came back from signing in, and the backends that have accepted a request since. Kept per backend:
  // one that accepts the token must not hide that another refuses it, or the sign-in would start over forever.
  let fresh = false;
  const accepted = new Set<ServiceName>();
  const rejected = new Set<ServiceName>();
  let redirecting: Promise<void> | null = null;
  const listeners = new Set<() => void>();

  function signIn(): Promise<void> {
    const state: SigninState = { returnTo: location() };
    // Several requests can fail at once; only one redirect starts.
    redirecting ??= manager.signinRedirect({ state }).catch((e: unknown) => {
      redirecting = null;
      throw e;
    });
    return redirecting;
  }

  return {
    api: (service) => ({
      getToken: async () => (await manager.getUser())?.access_token,
      renew: async () => {
        try {
          return (await manager.signinSilent())?.access_token;
        } catch {
          return undefined;
        }
      },
      onAccepted: () => {
        accepted.add(service);
      },
      onUnauthenticated: async () => {
        // The shared page itself needs no user; an old or refused sign-in only matters once the visitor goes elsewhere.
        if (isSharedPath(location())) return;
        if (fresh && !accepted.has(service)) {
          rejected.add(service);
          listeners.forEach((l) => l());
          return;
        }
        await signIn();
      },
    }),
    signIn,
    signedIn: () => {
      fresh = true;
      accepted.clear();
    },
    isRejected: (service) => rejected.has(service),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

import type { UserManager } from 'oidc-client-ts';
import type { ApiAuth } from '../api/fetch';
import { currentRoute, isSharedPath, type SigninState } from './oidc';

type Manager = Pick<UserManager, 'getUser' | 'signinSilent' | 'signinRedirect'>;

export interface Session extends ApiAuth {
  signIn: () => Promise<void>;
  /** The user just came back from signing in. */
  signedIn: () => void;
  /** The API refused the token of a sign-in that had just finished; signing in again would only loop. */
  isRejected: () => boolean;
  subscribe: (listener: () => void) => () => void;
}

/** Glue between the UserManager and the API client. */
export function createSession(manager: Manager, location: () => string = currentRoute): Session {
  // True from the return from sign-in until the API accepts a request.
  let fresh = false;
  let rejected = false;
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
    getToken: async () => (await manager.getUser())?.access_token,
    renew: async () => {
      try {
        return (await manager.signinSilent())?.access_token;
      } catch {
        return undefined;
      }
    },
    onAccepted: () => {
      fresh = false;
    },
    onUnauthenticated: async () => {
      // The shared page itself needs no user; an old or refused sign-in only matters once the visitor goes elsewhere.
      if (isSharedPath(location())) return;
      if (fresh) {
        rejected = true;
        listeners.forEach((l) => l());
        return;
      }
      await signIn();
    },
    signIn,
    signedIn: () => {
      fresh = true;
    },
    isRejected: () => rejected,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

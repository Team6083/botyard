import { ErrorResponse, UserManager, WebStorageStateStore, type SigninSilentArgs, type User } from 'oidc-client-ts';
import { BASE_PATH, withBase, type AppConfig } from '../config';

/** Carried through the OIDC `state` so the callback can return to where sign-in started. */
export interface SigninState {
  returnTo: string;
  automatic?: boolean;
}

/** Router path of the OIDC callback, relative to the base path. */
export const CALLBACK_PATH = '/auth/callback';

/**
 * Renews with the refresh token only: without one, oidc-client-ts would fall back to a hidden iframe. Concurrent
 * renewals (the automatic one and one after a 401) share one request, because with refresh token rotation using the
 * same refresh token twice ends the session.
 */
export class RefreshOnlyUserManager extends UserManager {
  private renewing: Promise<User | null> | null = null;

  override signinSilent(args?: SigninSilentArgs): Promise<User | null> {
    this.renewing ??= this.renewOnce(args).finally(() => {
      this.renewing = null;
    });
    return this.renewing;
  }

  private async renewOnce(args?: SigninSilentArgs): Promise<User | null> {
    const user = await this.getUser();
    if (!user?.refresh_token) throw new Error('No refresh token');
    return super.signinSilent(args);
  }
}

/**
 * Public client, Authorization Code + PKCE (S256). Tokens are kept in sessionStorage, so a reload stays signed in and
 * a public page still knows who is looking; closing the tab drops them.
 */
export function createUserManager(config: AppConfig, origin = window.location.origin, base = BASE_PATH): UserManager {
  return new RefreshOnlyUserManager({
    authority: config.oidc.authority,
    client_id: config.oidc.clientId,
    redirect_uri: `${origin}${withBase(CALLBACK_PATH, base)}`,
    post_logout_redirect_uri: `${origin}${withBase('/', base)}`,
    response_type: 'code',
    scope: config.oidc.scope,
    userStore: new WebStorageStateStore({ store: window.sessionStorage }),
    stateStore: new WebStorageStateStore({ store: window.sessionStorage }),
    automaticSilentRenew: true,
  });
}

/** The current browser location, used as the return target after sign-in. */
export function currentRoute(loc: Pick<Location, 'pathname' | 'search' | 'hash'> = window.location): string {
  return `${loc.pathname}${loc.search}${loc.hash}`;
}

export function isCallbackPath(pathname = window.location.pathname, base = BASE_PATH): boolean {
  return pathname === withBase(CALLBACK_PATH, base);
}

/** Pages behind a share link, for people who may have no account: opening one never starts a sign-in by itself. */
export function isSharedPath(pathname = window.location.pathname, base = BASE_PATH): boolean {
  return pathname.startsWith(withBase('/shared/', base));
}

/**
 * The return target of an OIDC state: a path of this app (one leading "/", inside the base path) that is not the
 * callback itself. Anything else becomes the app root.
 */
export function returnToFromState(state: unknown, base = BASE_PATH): string {
  const value = state && typeof state === 'object' ? (state as Partial<SigninState>).returnTo : undefined;
  const root = withBase('/', base);
  if (typeof value !== 'string' || !value.startsWith(root) || value.startsWith('//') || value.includes('\\')) return root;
  if (value.split(/[?#]/, 1)[0] === withBase(CALLBACK_PATH, base)) return root;
  return value;
}

const interactionErrors = new Set(['login_required', 'interaction_required', 'consent_required', 'account_selection_required']);

/** Only an automatic attempt may return to anonymous browsing without showing an error. */
export function anonymousReturnPath(error: unknown): string | undefined {
  if (!(error instanceof ErrorResponse) || !interactionErrors.has(error.error ?? '')) return;
  const state = error.state as Partial<SigninState> | undefined;
  if (state?.automatic === true) return returnToFromState(state);
}

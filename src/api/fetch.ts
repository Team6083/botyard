import { readApiError } from '@team6083/ui';

/** What the API client needs from the sign-in session. */
export interface ApiAuth {
  /** The current access token; undefined for an anonymous visitor. */
  getToken: () => Promise<string | undefined>;
  /** Renews the token once; undefined when that fails. */
  renew: () => Promise<string | undefined>;
  /** The API accepted who is calling. */
  onAccepted: () => void;
  /** The API needs a (new) sign-in. */
  onUnauthenticated: () => Promise<void>;
}

/**
 * The fetch every API client uses: sends the bearer token when there is one, renews it once after a 401 and then
 * starts a sign-in, and throws an ApiError for every answer that is not 2xx. Nothing else is retried.
 */
export function createAuthedFetch(auth: ApiAuth, onResponse?: (res: Response) => void) {
  async function send(request: Request, token: string | undefined): Promise<Response> {
    if (token) request.headers.set('Authorization', `Bearer ${token}`);
    const res = await fetch(request);
    onResponse?.(res);
    return res;
  }

  return async (request: Request): Promise<Response> => {
    const again = request.clone();
    const token = await auth.getToken();
    let res = await send(request, token);
    if (res.status === 401 && token) {
      const renewed = await auth.renew();
      if (renewed) res = await send(again, renewed);
    }
    if (res.status === 401) await auth.onUnauthenticated();
    else if (token) auth.onAccepted();
    if (!res.ok) throw await readApiError(res);
    return res;
  };
}

/** For what is public to whoever has the address: never sends who is asking, so an old sign-in cannot get in the way. */
export function createAnonymousFetch(onResponse?: (res: Response) => void) {
  const nobody: ApiAuth = { getToken: async () => undefined, renew: async () => undefined, onAccepted: () => undefined, onUnauthenticated: async () => undefined };
  return createAuthedFetch(nobody, onResponse);
}

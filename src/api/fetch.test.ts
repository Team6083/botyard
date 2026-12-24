import { ApiError } from '@team6083/ui';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAuthedFetch } from './fetch';

const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });
const error = (status: number, code: string) => answer(status, { error: { code, message: 'x' } });

function setup(answers: Response[]) {
  const sent: { auth: string | null; body: string }[] = [];
  vi.stubGlobal('fetch', async (req: Request) => {
    sent.push({ auth: req.headers.get('Authorization'), body: await req.text() });
    return answers.shift()!;
  });
  const auth = {
    getToken: vi.fn(async (): Promise<string | undefined> => 'old'),
    renew: vi.fn(async (): Promise<string | undefined> => 'new'),
    onAccepted: vi.fn(),
    onUnauthenticated: vi.fn(async () => undefined),
  };
  const call = () => createAuthedFetch(auth)(new Request('https://api.example.org/x', { method: 'POST', body: 'payload' }));
  return { sent, auth, call };
}

describe('createAuthedFetch', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('renews once after a 401 and sends the same body again', async () => {
    const { sent, auth, call } = setup([error(401, 'unauthenticated'), answer(200)]);
    expect((await call()).status).toBe(200);
    expect(sent).toEqual([{ auth: 'Bearer old', body: 'payload' }, { auth: 'Bearer new', body: 'payload' }]);
    expect(auth.onUnauthenticated).not.toHaveBeenCalled();
    expect(auth.onAccepted).toHaveBeenCalled();
  });
  it('starts a sign-in when the renewed token is refused too', async () => {
    const { sent, auth, call } = setup([error(401, 'unauthenticated'), error(401, 'unauthenticated')]);
    await expect(call()).rejects.toMatchObject({ status: 401 });
    expect(sent).toHaveLength(2);
    expect(auth.onUnauthenticated).toHaveBeenCalledTimes(1);
  });
  it('sends no Authorization header for anonymous visitors, and does not renew', async () => {
    const { sent, auth, call } = setup([error(401, 'unauthenticated')]);
    auth.getToken.mockResolvedValue(undefined);
    await expect(call()).rejects.toBeInstanceOf(ApiError);
    expect(sent[0]!.auth).toBeNull();
    expect(auth.renew).not.toHaveBeenCalled();
    expect(auth.onUnauthenticated).toHaveBeenCalledTimes(1);
  });
  it('throws the standard error for other failures without retrying', async () => {
    const { sent, call } = setup([error(503, 'upstream_unavailable')]);
    await expect(call()).rejects.toMatchObject({ status: 503, code: 'upstream_unavailable' });
    expect(sent).toHaveLength(1);
  });
});

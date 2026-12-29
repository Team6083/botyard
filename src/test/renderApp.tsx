import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import { createQueryClient } from '../App';
import { partNumbersBuild, workOrdersBuild } from '../api/builds';
import { createAuthedFetch } from '../api/fetch';
import { createPartNumbersClient, PartNumbersContext } from '../api/part-numbers/client';
import { createWorkOrdersClient, WorkOrdersContext } from '../api/work-orders/client';
import { Provider } from '../components/Provider';
import i18n from '../i18n';
import { routes } from '../router';

/** An answer of the fake API: a status, a body and extra headers. */
export type Answer = [status: number, body: unknown, headers?: Record<string, string>];
/** Handlers by "METHOD /path" below /api/v1, for work-orders with "work-orders " before it; a request without one fails the test with a 500. */
export type Handlers = Record<string, (request: Request) => Answer | Promise<Answer>>;

export const apiError = (status: number, code: string, details?: unknown): Answer => [status, { error: { code, message: 'server text', details } }];

/** Renders the whole app at `path` against a fake API, without work-orders unless told. The test file mocks `useSession` and the runtime config. */
export function renderApp(path: string, handlers: Handlers, { workOrders = false } = {}) {
  vi.stubGlobal('fetch', async (request: Request | string) => {
    if (typeof request === 'string') return new Response('{}', { status: 404 });
    const { hostname } = new URL(request.url);
    const key = `${hostname === 'work-orders.example.org' ? 'work-orders ' : ''}${request.method} ${decodeURIComponent(new URL(request.url).pathname).replace('/api/v1', '')}`;
    const [status, body, extra] = (await handlers[key]?.(request)) ?? apiError(500, `no_handler ${key}`);
    return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { ...extra, 'X-App-Version': '1.2.3', 'X-App-Commit': 'fedcba9876543210' } });
  });
  const auth = { getToken: async () => 'token', renew: async () => undefined, onAccepted: () => undefined, onUnauthenticated: async () => undefined };
  render(
    <I18nextProvider i18n={i18n}>
      <Provider>
        <QueryClientProvider client={createQueryClient()}>
          <PartNumbersContext.Provider value={createPartNumbersClient('https://api.example.org', createAuthedFetch(auth, partNumbersBuild.record))}>
            <WorkOrdersContext.Provider value={workOrders ? createWorkOrdersClient('https://work-orders.example.org', createAuthedFetch(auth, workOrdersBuild.record)) : null}>
              <RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />
            </WorkOrdersContext.Provider>
          </PartNumbersContext.Provider>
        </QueryClientProvider>
      </Provider>
    </I18nextProvider>,
  );
}

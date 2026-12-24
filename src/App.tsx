import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '@team6083/ui';
import { useState } from 'react';
import { RouterProvider } from 'react-router';
import { partNumbersBuild } from './api/builds';
import { createAuthedFetch } from './api/fetch';
import { createPartNumbersClient, PartNumbersContext } from './api/part-numbers/client';
import { AppAuth } from './auth/AppAuth';
import { createUserManager } from './auth/oidc';
import { createSession } from './auth/session';
import { useRuntimeConfig } from './config';
import { createAppRouter } from './router';

/** Reads are tried once more when the server or the network failed; an answer such as 403 or 404 is final. */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, retry: (failures, error) => failures < 1 && !(error instanceof ApiError && error.status < 500) } },
  });
}

export function App() {
  const config = useRuntimeConfig();
  const [app] = useState(() => {
    const manager = createUserManager(config);
    const session = createSession(manager);
    return {
      manager,
      session,
      partNumbers: createPartNumbersClient(config.apis.partNumbers.baseUrl, createAuthedFetch(session, partNumbersBuild.record)),
      queryClient: createQueryClient(),
    };
  });
  return (
    <AppAuth manager={app.manager} session={app.session}>
      <QueryClientProvider client={app.queryClient}>
        <PartNumbersContext.Provider value={app.partNumbers}>
          <Pages />
        </PartNumbersContext.Provider>
      </QueryClientProvider>
    </AppAuth>
  );
}

/** Mounted after a sign-in has finished, so the router starts on the restored route. */
function Pages() {
  const [router] = useState(() => createAppRouter());
  return <RouterProvider router={router} />;
}

import { Button, Code, Spinner } from '@chakra-ui/react';
import { StatusPage } from '@team6083/ui';
import type { UserManager } from 'oidc-client-ts';
import { useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AuthProvider, useAuth } from 'react-oidc-context';
import { withBase } from '../config';
import { isCallbackPath, returnToFromState } from './oidc';
import type { Session } from './session';
import { SessionContext } from './useSession';

/**
 * Finishes a sign-in and loads the stored one before showing `children`. Signing in is optional: anonymous visitors
 * see the app too, and requests that need a user start the sign-in.
 */
export function AppAuth({ manager, session, children }: { manager: UserManager; session: Session; children: ReactNode }) {
  return (
    <AuthProvider
      userManager={manager}
      skipSigninCallback={!isCallbackPath()}
      onSigninCallback={(user) => {
        session.signedIn();
        // Before the router mounts, so it starts on the restored route.
        window.history.replaceState(null, '', returnToFromState(user?.state));
      }}
    >
      <SessionContext.Provider value={session}>
        <Gate session={session}>{children}</Gate>
      </SessionContext.Provider>
    </AuthProvider>
  );
}

function Gate({ session, children }: { session: Session; children: ReactNode }) {
  const { t } = useTranslation();
  const auth = useAuth();
  const rejected = useSyncExternalStore(session.subscribe, session.isRejected);

  if (auth.isLoading && !auth.activeNavigator) {
    return <StatusPage minH="100vh" icon={<Spinner />} title={t('auth.loading')} />;
  }
  if (auth.error?.source === 'signinCallback') {
    return (
      <StatusPage
        minH="100vh"
        title={t('auth.failed.title')}
        description={t('auth.failed.body')}
        actions={<Button size="sm" onClick={() => window.location.replace(withBase('/'))}>{t('actions.home')}</Button>}
      >
        <Code whiteSpace="pre-wrap" wordBreak="break-word" p="3">{auth.error.message}</Code>
      </StatusPage>
    );
  }
  if (rejected) {
    return (
      <StatusPage
        minH="100vh"
        title={t('auth.rejected.title')}
        description={t('auth.rejected.body')}
        actions={<Button size="sm" onClick={() => void session.signIn()}>{t('auth.signInAgain')}</Button>}
      />
    );
  }
  return children;
}

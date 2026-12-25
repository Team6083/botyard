import { Button, Code, Spinner } from '@chakra-ui/react';
import { StatusPage } from '@team6083/ui';
import type { UserManager } from 'oidc-client-ts';
import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AuthProvider, useAuth } from 'react-oidc-context';
import { withBase } from '../config';
import { anonymousReturnPath, currentRoute, isCallbackPath, isSharedPath, returnToFromState } from './oidc';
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

const autoSignInKey = 'botyard.autoSignIn';

function Gate({ session, children }: { session: Session; children: ReactNode }) {
  const { t } = useTranslation();
  const auth = useAuth();
  const rejected = useSyncExternalStore(session.subscribe, session.isRejected);

  const fallback = auth.error?.source === 'signinCallback' ? anonymousReturnPath(auth.error.innerError) : undefined;
  const shouldTry = !auth.isLoading && !auth.activeNavigator && !auth.isAuthenticated && !auth.error &&
    !rejected && !isCallbackPath() && !isSharedPath() && !sessionStorage.getItem(autoSignInKey);

  useEffect(() => {
    if (fallback) {
      window.location.replace(fallback);
      return;
    }
    // Mark the tab before navigating, including when React replays effects in Strict Mode.
    if (auth.isAuthenticated || (shouldTry && !sessionStorage.getItem(autoSignInKey))) {
      sessionStorage.setItem(autoSignInKey, '1');
      if (shouldTry) void auth.signinRedirect({ prompt: 'none', state: { automatic: true, returnTo: currentRoute() } });
    }
  }, [auth, fallback, shouldTry]);

  if (fallback || shouldTry || auth.activeNavigator === 'signinRedirect' || (auth.isLoading && !auth.activeNavigator)) {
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

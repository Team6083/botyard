import { toaster } from '@team6083/ui';
import type { UserProfile } from 'oidc-client-ts';
import { createContext, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from 'react-oidc-context';
import type { Session } from './session';

export const SessionContext = createContext<Session | null>(null);

export interface CurrentSession {
  /** The signed-in user's claims; null for an anonymous visitor. */
  user: UserProfile | null;
  signIn: () => void;
  signOut: () => void;
}

export function useSession(): CurrentSession {
  const { t } = useTranslation();
  const auth = useAuth();
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession used outside AppAuth');
  const failed = () => toaster.error({ title: t('auth.unreachable') });
  return {
    user: auth.user?.profile ?? null,
    signIn: () => void session.signIn().catch(failed),
    signOut: () => void auth.signoutRedirect().catch(failed),
  };
}

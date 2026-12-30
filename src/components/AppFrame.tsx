import { AccountMenu, AppCommitProvider, AppShell, BuildInfo, LanguageMenu, memberDisplayName, SignInButton, SignOutMenuItem, useFrontendOutdated, type NavLink } from '@team6083/ui';
import { useContext, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useLocation } from 'react-router';
import { partNumbersBuild, useBackendBuild, workOrdersBuild } from '../api/builds';
import { WorkOrdersContext } from '../api/work-orders/client';
import { useSession } from '../auth/useSession';
import { useRuntimeConfig, withBase } from '../config';
import { SUPPORTED_LANGUAGES, type Language } from '../i18n';
import { useChangeLanguage } from '../i18n/useLanguage';
import { modules } from '../modules';
import { useIsServerAdmin } from '../modules/projects/useMe';

const renderLink = (href: string, children: ReactNode) => <Link to={href}>{children}</Link>;

/** The team app frame around every page. A newer deployment of this front end shows a banner and never blocks writes. */
export function AppFrame() {
  const { t } = useTranslation();
  const { orgName } = useRuntimeConfig();
  const { pathname } = useLocation();
  const frontendOutdated = useFrontendOutdated({ buildCommit: __APP_COMMIT__, url: withBase('/version.json') });
  const builds = [
    { name: t('app.partNumbersApi'), build: useBackendBuild(partNumbersBuild) },
    { name: t('app.workOrdersApi'), build: useBackendBuild(workOrdersBuild) },
  ];
  const hasWorkOrders = useContext(WorkOrdersContext) !== null;
  const isServerAdmin = useIsServerAdmin();
  const nav = modules
    .flatMap((m) => m.nav ?? [])
    .filter((e) => (!e.adminOnly || isServerAdmin) && (!e.needsWorkOrders || hasWorkOrders))
    .map((e): NavLink => ({
      href: e.href,
      label: e.badge ? <>{t(e.label)}{e.badge}</> : t(e.label),
      icon: e.icon,
      active: pathname === e.href || (e.prefixes ?? []).some((p) => pathname.startsWith(`${p}/`)),
    }));
  return (
    <AppCommitProvider buildCommit={null} frontendOutdated={frontendOutdated}>
      <AppShell
        width="column"
        appName={t('app.name')}
        orgName={orgName}
        nav={nav}
        renderLink={renderLink}
        account={<Account />}
        buildInfo={
          <BuildInfo
            name={t('app.name')}
            commit={__APP_COMMIT__ === 'unknown' ? null : __APP_COMMIT__}
            builtAt={__APP_BUILT_AT__}
            components={builds.flatMap(({ name, build }) => (build ? [{ name, ...build }] : []))}
          />
        }
      >
        <Outlet />
      </AppShell>
    </AppCommitProvider>
  );
}

function Account() {
  const { t, i18n } = useTranslation();
  const { user, signIn, signOut } = useSession();
  const { change } = useChangeLanguage();
  if (!user) return <SignInButton onClick={signIn} />;
  return (
    <AccountMenu name={memberDisplayName(user) || user.email || t('auth.unknownUser')} image={user.picture} detail={user.email}>
      <LanguageMenu
        languages={SUPPORTED_LANGUAGES.map((value) => ({ value, label: t(`language.${value}`) }))}
        value={i18n.resolvedLanguage ?? 'en'}
        onChange={(value) => change(value as Language)}
      />
      <SignOutMenuItem onSelect={signOut} />
    </AccountMenu>
  );
}

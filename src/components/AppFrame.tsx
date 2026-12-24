import { AppCommitProvider, AppShell, BuildInfo, useFrontendOutdated } from '@team6083/ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router';
import { useRuntimeConfig, withBase } from '../config';

const renderLink = (href: string, children: ReactNode) => <Link to={href}>{children}</Link>;

/** The team app frame around every page. A newer deployment of this front end shows a banner and never blocks writes. */
export function AppFrame() {
  const { t } = useTranslation();
  const { orgName } = useRuntimeConfig();
  const frontendOutdated = useFrontendOutdated({ buildCommit: __APP_COMMIT__, url: withBase('/version.json') });
  return (
    <AppCommitProvider buildCommit={null} frontendOutdated={frontendOutdated}>
      <AppShell
        appName={t('app.name')}
        orgName={orgName}
        nav={[]}
        renderLink={renderLink}
        buildInfo={<BuildInfo name={t('app.name')} commit={__APP_COMMIT__ === 'unknown' ? null : __APP_COMMIT__} builtAt={__APP_BUILT_AT__} />}
      >
        <Outlet />
      </AppShell>
    </AppCommitProvider>
  );
}

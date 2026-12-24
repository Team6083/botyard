import { Badge, Stack, Tabs } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { TitleBar } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useLocation, useParams } from 'react-router';
import { usePartNumbers } from '../../api/part-numbers/client';
import { PageError, PageSkeleton } from '../../components/PageStates';
import { RouteAnchor } from '../../components/RouteLinks';
import type { ProjectTab } from '../types';
import { orgPath, projectPath } from './paths';
import { projectQuery } from './queries';
import { ProjectContext } from './useProject';
import { VisibilityBadge } from './VisibilityBadge';

/** The project page: its name and the tabs the modules add. */
export function ProjectLayout({ tabs }: { tabs: ProjectTab[] }) {
  const { t } = useTranslation('projects');
  const { org = '', proj = '' } = useParams();
  const { pathname } = useLocation();
  const query = useQuery(projectQuery(usePartNumbers(), org, proj));
  const project = query.data;
  if (!project) {
    return query.isPending ? <PageSkeleton /> : <PageError error={query.error} onRetry={() => void query.refetch()} />;
  }
  const base = projectPath(project);
  const current = tabs.find((tab) => pathname === `${base}/${tab.path}` || pathname.startsWith(`${base}/${tab.path}/`));
  return (
    <ProjectContext.Provider value={project}>
      <Stack gap="6">
        <TitleBar
          level={1}
          title={project.name}
          after={
            <>
              <Badge variant="outline" fontFamily="mono">{project.prefix}</Badge>
              <VisibilityBadge visibility={project.visibility} />
            </>
          }
          description={<RouteAnchor to={orgPath(project.orgKey)} color="fg.muted" aria-label={t('openOrg', { name: project.orgName })}>{project.orgName}</RouteAnchor>}
        />
        <Tabs.Root value={current?.path ?? ''} navigate={() => undefined}>
          <Tabs.List>
            {tabs.map((tab) => (
              <Tabs.Trigger key={tab.path} value={tab.path} asChild>
                <Link to={`${base}/${tab.path}`}>
                  {tab.icon}
                  {t(tab.label)}
                </Link>
              </Tabs.Trigger>
            ))}
          </Tabs.List>
        </Tabs.Root>
        <Outlet />
      </Stack>
    </ProjectContext.Provider>
  );
}

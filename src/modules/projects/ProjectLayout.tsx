import { Badge, Stack } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { TitleBar } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import { Outlet, useParams } from 'react-router';
import { usePartNumbers } from '../../api/part-numbers/client';
import { LinkTabs } from '../../components/LinkTabs';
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
  const query = useQuery(projectQuery(usePartNumbers(), org, proj));
  const project = query.data;
  if (!project) {
    return query.isPending ? <PageSkeleton /> : <PageError error={query.error} onRetry={() => void query.refetch()} />;
  }
  const base = projectPath(project);
  return (
    <ProjectContext.Provider value={project}>
      <Stack gap="6">
        <TitleBar
          level={1}
          title={project.name}
          after={
            <>
              <Badge variant="outline">{project.prefix}</Badge>
              <VisibilityBadge visibility={project.visibility} />
              {project.orgStatus === 'archived' && <Badge colorPalette="orange">{t('orgArchived')}</Badge>}
            </>
          }
          description={<RouteAnchor to={orgPath(project.orgKey)} color="fg.muted" aria-label={t('openOrg', { name: project.orgName })}>{project.orgName}</RouteAnchor>}
        />
        <LinkTabs tabs={tabs.filter((tab) => !tab.scope || [tab.scope].flat().some((s) => project.myScopes.includes(s))).map((tab) => ({ to: `${base}/${tab.path}`, label: t(tab.label), icon: tab.icon }))} />
        <Outlet />
      </Stack>
    </ProjectContext.Provider>
  );
}

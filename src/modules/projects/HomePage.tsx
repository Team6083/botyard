import { Badge, Button, Stack, Text } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { EmptyState, SignInButton, TitleBar } from '@team6083/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuFolderKanban, LuPlus } from 'react-icons/lu';
import { usePartNumbers, type Org } from '../../api/part-numbers/client';
import { useSession } from '../../auth/useSession';
import { PageError, PageSkeleton } from '../../components/PageStates';
import { RouteAnchor } from '../../components/RouteLinks';
import { OrgDialog } from './OrgDialog';
import { PartNumberSearch } from './PartNumberSearch';
import { orgPath } from './paths';
import { ProjectTable } from './ProjectTable';
import { orgsQuery, projectsQuery } from './queries';
import { useIsServerAdmin } from './useMe';

export function HomePage() {
  const { t } = useTranslation('projects');
  const { user, signIn } = useSession();
  const isServerAdmin = useIsServerAdmin();
  const [creating, setCreating] = useState(false);
  return (
    <Stack gap="8">
      <TitleBar
        level={1}
        title={t('nav')}
        end={isServerAdmin && (
          <Button size="sm" onClick={() => setCreating(true)}>
            <LuPlus />
            {t('newOrg')}
          </Button>
        )}
      />
      <PartNumberSearch />
      {user ? (
        <ProjectList />
      ) : (
        <EmptyState icon={<LuFolderKanban />} title={t('signIn.title')} description={t('signIn.body')} actions={<SignInButton onClick={signIn} />} />
      )}
      <OrgDialog open={creating} onClose={() => setCreating(false)} />
    </Stack>
  );
}

/** Every project the user can see, under its organization; organizations without a project are listed too, archived ones on request. */
function ProjectList() {
  const { t } = useTranslation('projects');
  const api = usePartNumbers();
  const orgs = useQuery(orgsQuery(api));
  const projects = useQuery(projectsQuery(api));
  const [showArchived, setShowArchived] = useState(false);
  const failed = [orgs, projects].find((q) => q.isError && !q.data);
  if (failed) return <PageError error={failed.error} onRetry={() => void failed.refetch()} />;
  if (!orgs.data || !projects.data) return <PageSkeleton />;
  if (orgs.data.length === 0) return <EmptyState icon={<LuFolderKanban />} title={t('none.title')} description={t('none.body')} />;
  const archived = orgs.data.filter((o) => o.status === 'archived');
  const active = orgs.data.filter((o) => o.status !== 'archived');
  const section = (org: Org) => (
    <Stack key={org.id} gap="3" as="section">
      <TitleBar title={<RouteAnchor to={orgPath(org.key)}>{org.name}</RouteAnchor>} after={org.status === 'archived' && <Badge colorPalette="orange">{t('archived')}</Badge>} />
      <ProjectTable
        label={org.name}
        projects={projects.data.filter((p) => p.orgKey === org.key)}
        empty={<Text color="fg.muted">{t('noneInOrg')}</Text>}
      />
    </Stack>
  );
  return (
    <>
      {active.map(section)}
      {active.length === 0 && <EmptyState icon={<LuFolderKanban />} title={t('onlyArchived')} />}
      {showArchived && archived.map(section)}
      {archived.length > 0 && (
        <Button size="sm" variant="ghost" alignSelf="start" onClick={() => setShowArchived(!showArchived)}>
          {showArchived ? t('hideArchived') : t('showArchived', { count: archived.length })}
        </Button>
      )}
    </>
  );
}

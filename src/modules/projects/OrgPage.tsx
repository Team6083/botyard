import { Stack } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { EmptyState, PageColumn, TitleBar } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import { LuFolderKanban } from 'react-icons/lu';
import { useParams } from 'react-router';
import { usePartNumbers } from '../../api/part-numbers/client';
import { PageError, PageSkeleton } from '../../components/PageStates';
import { ProjectTable } from './ProjectTable';
import { orgQuery, projectsQuery } from './queries';

export function OrgPage() {
  const { t } = useTranslation('projects');
  const { org: key = '' } = useParams();
  const api = usePartNumbers();
  const org = useQuery(orgQuery(api, key));
  const projects = useQuery(projectsQuery(api));
  const failed = [org, projects].find((q) => q.isError && !q.data);
  if (failed) return <PageError error={failed.error} onRetry={() => void failed.refetch()} />;
  if (!org.data || !projects.data) return <PageSkeleton />;
  return (
    <PageColumn>
      <Stack gap="6">
        <TitleBar level={1} title={org.data.name} />
        <ProjectTable
          label={t('nav')}
          projects={projects.data.filter((p) => p.orgKey === org.data.key)}
          empty={<EmptyState icon={<LuFolderKanban />} title={t('noneInOrg')} />}
        />
      </Stack>
    </PageColumn>
  );
}

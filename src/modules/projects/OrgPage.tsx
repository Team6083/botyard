import { Button, Stack } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { EmptyState, PageColumn, TitleBar } from '@team6083/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuFolderKanban, LuPlus } from 'react-icons/lu';
import { useParams } from 'react-router';
import { usePartNumbers } from '../../api/part-numbers/client';
import { pageState } from '../../components/PageStates';
import { AccessSection } from './AccessSection';
import { RenameOrgDialog } from './OrgDialog';
import { NewProjectDialog } from './ProjectDialogs';
import { ProjectTable } from './ProjectTable';
import { orgQuery, projectsQuery } from './queries';
import { useIsServerAdmin } from './useMe';

export function OrgPage() {
  const { t } = useTranslation('projects');
  const { org: key = '' } = useParams();
  const api = usePartNumbers();
  const org = useQuery(orgQuery(api, key));
  const projects = useQuery(projectsQuery(api));
  const isServerAdmin = useIsServerAdmin();
  const [dialog, setDialog] = useState<'rename' | 'project' | null>(null);
  const wait = pageState(org, projects);
  if (wait || !org.data || !projects.data) return wait;
  // The server's own answer, server admins included.
  const isAdmin = org.data.myRole === 'admin';
  return (
    <PageColumn>
      <Stack gap="8">
        <TitleBar
          level={1}
          title={org.data.name}
          end={isServerAdmin && <Button size="sm" variant="outline" onClick={() => setDialog('rename')}>{t('renameOrg')}</Button>}
        />
        <Stack gap="3" as="section">
          <TitleBar
            title={t('projects')}
            end={isAdmin && (
              <Button size="sm" onClick={() => setDialog('project')}>
                <LuPlus />
                {t('newProject')}
              </Button>
            )}
          />
          <ProjectTable
            label={t('nav')}
            projects={projects.data.filter((p) => p.orgKey === org.data.key)}
            empty={<EmptyState icon={<LuFolderKanban />} title={t('noneInOrg')} />}
          />
        </Stack>
        {isAdmin && <AccessSection scope={{ org: org.data.key, name: org.data.name }} />}
        <RenameOrgDialog open={dialog === 'rename'} onClose={() => setDialog(null)} org={org.data} />
        <NewProjectDialog open={dialog === 'project'} onClose={() => setDialog(null)} org={org.data} />
      </Stack>
    </PageColumn>
  );
}

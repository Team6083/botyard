import { Alert, Badge, Button, HStack, Stack } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { EmptyState, TitleBar } from '@team6083/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuFolderKanban, LuPlus } from 'react-icons/lu';
import { useParams } from 'react-router';
import { usePartNumbers } from '../../api/part-numbers/client';
import { pageState } from '../../components/PageStates';
import { AccessSection } from './AccessSection';
import { projectAccess } from './bindings';
import { EditOrgDialog } from './OrgDialog';
import { OrgStatusDialog } from './OrgStatusDialog';
import { NewProjectDialog } from './ProjectDialogs';
import { ProjectTable } from './ProjectTable';
import { orgQuery, projectsQuery } from './queries';
import { useIsServerAdmin } from './useMe';

export function OrgPage() {
  const { t, i18n } = useTranslation('projects');
  const { org: key = '' } = useParams();
  const api = usePartNumbers();
  const org = useQuery(orgQuery(api, key));
  const projects = useQuery(projectsQuery(api));
  const isServerAdmin = useIsServerAdmin();
  const [dialog, setDialog] = useState<'edit' | 'project' | 'archive' | 'unarchive' | null>(null);
  const wait = pageState(org, projects);
  if (wait || !org.data || !projects.data) return wait;
  // What the server grants on the organization; in an archived one that is only viewing.
  const scopes = org.data.myScopes;
  const archived = org.data.status === 'archived';
  return (
    <Stack gap="8">
      <TitleBar
        level={1}
        title={org.data.name}
        after={
          <>
            <Badge variant="outline">{org.data.prefix}</Badge>
            {archived && <Badge colorPalette="orange">{t('archived')}</Badge>}
          </>
        }
        end={isServerAdmin && (
          <HStack>
            {!archived && <Button size="sm" variant="outline" onClick={() => setDialog('edit')}>{t('common:actions.edit')}</Button>}
            <Button size="sm" variant="outline" onClick={() => setDialog(archived ? 'unarchive' : 'archive')}>{t(archived ? 'unarchive' : 'archive')}</Button>
          </HStack>
        )}
      />
      {org.data.archivedAt && (
        <Alert.Root status="info">
          <Alert.Indicator />
          <Alert.Description>{t('archivedNotice', { date: new Date(org.data.archivedAt).toLocaleDateString(i18n.language, { dateStyle: 'medium' }) })}</Alert.Description>
        </Alert.Root>
      )}
      <Stack gap="3" as="section">
        <TitleBar
          title={t('projects')}
          end={scopes.includes('core:create_project') && (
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
      {scopes.includes('core:manage_members') && <AccessSection access={projectAccess(api, { org: org.data.key, name: org.data.name })} />}
      <EditOrgDialog open={dialog === 'edit'} onClose={() => setDialog(null)} org={org.data} />
      <OrgStatusDialog open={dialog === 'archive'} onClose={() => setDialog(null)} org={org.data} action="archive" />
      <OrgStatusDialog open={dialog === 'unarchive'} onClose={() => setDialog(null)} org={org.data} action="unarchive" />
      <NewProjectDialog open={dialog === 'project'} onClose={() => setDialog(null)} org={org.data} />
    </Stack>
  );
}

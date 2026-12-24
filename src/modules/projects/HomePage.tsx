import { Button, HStack, Input, Stack, Text } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { EmptyState, PageColumn, SignInButton, TitleBar } from '@team6083/ui';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { LuFolderKanban, LuPlus, LuSearch } from 'react-icons/lu';
import { useNavigate } from 'react-router';
import { usePartNumbers } from '../../api/part-numbers/client';
import { useSession } from '../../auth/useSession';
import { PageError, PageSkeleton } from '../../components/PageStates';
import { RouteAnchor } from '../../components/RouteLinks';
import { FormField } from '../../components/ui/field';
import { OrgDialog } from './OrgDialog';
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
    <PageColumn>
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
    </PageColumn>
  );
}

/** Opens an item by its full part number. */
function PartNumberSearch() {
  const { t } = useTranslation('projects');
  const navigate = useNavigate();
  const [value, setValue] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const partNumber = value.trim();
    if (partNumber) void navigate(`/pn/${encodeURIComponent(partNumber)}`);
  };
  return (
    <form onSubmit={submit} role="search">
      <HStack align="end" maxW="lg">
        <FormField label={t('search.label')} flex="1">
          <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder={t('search.placeholder')} autoComplete="off" spellCheck={false} />
        </FormField>
        <Button type="submit" variant="outline">
          <LuSearch />
          {t('search.submit')}
        </Button>
      </HStack>
    </form>
  );
}

/** Every project the user can see, under its organization; organizations without a project are listed too. */
function ProjectList() {
  const { t } = useTranslation('projects');
  const api = usePartNumbers();
  const orgs = useQuery(orgsQuery(api));
  const projects = useQuery(projectsQuery(api));
  const failed = [orgs, projects].find((q) => q.isError && !q.data);
  if (failed) return <PageError error={failed.error} onRetry={() => void failed.refetch()} />;
  if (!orgs.data || !projects.data) return <PageSkeleton />;
  if (orgs.data.length === 0) return <EmptyState icon={<LuFolderKanban />} title={t('none.title')} description={t('none.body')} />;
  return orgs.data.map((org) => (
    <Stack key={org.id} gap="3" as="section">
      <TitleBar title={<RouteAnchor to={orgPath(org.key)}>{org.name}</RouteAnchor>} />
      <ProjectTable
        label={org.name}
        projects={projects.data.filter((p) => p.orgKey === org.key)}
        empty={<Text color="fg.muted">{t('noneInOrg')}</Text>}
      />
    </Stack>
  ));
}

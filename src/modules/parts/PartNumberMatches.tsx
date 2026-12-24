import { HStack, Stack, Text } from '@chakra-ui/react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { DataTable, EmptyState, SignInButton, TitleBar, type DataColumn } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import { LuPackage } from 'react-icons/lu';
import { useNavigate } from 'react-router';
import { usePartNumbers, type Item, type Project } from '../../api/part-numbers/client';
import { useSession } from '../../auth/useSession';
import { CopyText } from '../../components/CopyText';
import { ErrorAlert } from '../../components/ErrorAlert';
import { PageError, PageSkeleton } from '../../components/PageStates';
import { RouteAnchor } from '../../components/RouteLinks';
import { PartNumberSearch } from '../projects/PartNumberSearch';
import { projectsQuery } from '../projects/queries';
import { ItemBadges } from './ItemBadges';
import { itemPath } from './paths';
import { itemsQuery } from './queries';

const MAX_SHOWN = 50;

/** For a number no item has: the field to correct it, and the items whose number contains what was typed. */
export function PartNumberMatches({ text }: { text: string }) {
  const { t } = useTranslation('parts');
  const { user, signIn } = useSession();
  return (
    <Stack gap="6">
      <TitleBar level={1} title={t('searchTitle')} />
      <PartNumberSearch key={text} initial={text} />
      {user ? (
        <Matches text={text} />
      ) : (
        <EmptyState icon={<LuPackage />} title={t('searchNone', { text })} description={t('searchSignIn')} actions={<SignInButton onClick={signIn} />} />
      )}
    </Stack>
  );
}

interface Match {
  item: Item;
  project: Project;
}

/** The API finds whole numbers only, so this looks through the items of every project the user can see. */
function Matches({ text }: { text: string }) {
  const { t } = useTranslation('parts');
  const api = usePartNumbers();
  const navigate = useNavigate();
  const projects = useQuery(projectsQuery(api));
  const lists = useQueries({ queries: (projects.data ?? []).map((p) => itemsQuery(api, p)) });
  if (!projects.data) return projects.isError ? <PageError error={projects.error} onRetry={() => void projects.refetch()} /> : <PageSkeleton />;
  if (lists.some((l) => l.isPending)) return <PageSkeleton />;

  const q = text.trim().toLowerCase();
  const matches = projects.data.flatMap((project, i): Match[] =>
    (lists[i]?.data ?? []).filter((item) => item.partNumber.toLowerCase().includes(q)).map((item) => ({ item, project })),
  );
  const failed = lists.filter((l) => l.isError && !l.data);
  const columns: DataColumn<Match>[] = [
    { key: 'partNumber', header: t('partNumber'), cell: ({ item }) => <CopyText value={item.partNumber} label={t('partNumber')} /> },
    {
      key: 'name',
      header: t('name'),
      priority: 'primary',
      cell: ({ item, project }) => (
        <HStack>
          <RouteAnchor to={itemPath(project, item)}>{item.name}</RouteAnchor>
          <ItemBadges item={item} />
        </HStack>
      ),
    },
    { key: 'project', header: t('project'), cell: ({ project }) => project.name },
  ];
  return (
    <Stack gap="4">
      {/* Some projects could not be searched, so the list may lack items. */}
      {failed[0] && <ErrorAlert error={failed[0].error} onRetry={() => failed.forEach((l) => void l.refetch())} />}
      {matches.length > 0 && <Text color="fg.muted">{t('searchPartial', { text })}</Text>}
      <DataTable
        aria-label={t('searchResults')}
        rows={matches.slice(0, MAX_SHOWN)}
        columns={columns}
        getRowId={({ item }) => item.id}
        emptyCell="—"
        empty={<EmptyState icon={<LuPackage />} title={t('searchNone', { text })} description={t('searchNoneHelp')} />}
        onRowClick={({ item, project }, e) => {
          if (!e.metaKey && !e.ctrlKey) void navigate(itemPath(project, item));
        }}
      />
      {matches.length > MAX_SHOWN && <Text color="fg.muted">{t('searchMore', { shown: MAX_SHOWN, count: matches.length })}</Text>}
    </Stack>
  );
}

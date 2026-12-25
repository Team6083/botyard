import { Stack } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { StatusPage, TitleBar } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { hasCode } from '../../api/errors';
import { usePartNumbers } from '../../api/part-numbers/client';
import { pageState } from '../../components/PageStates';
import { sharedReleaseQuery } from './queries';
import { ReleaseView } from './ReleaseView';

/** One release for anyone who has its share link, without the project around it. */
export function SharedReleasePage() {
  return (
    <>
      {/* The address is the secret: keep it out of search engines and of the sites the page links to. */}
      <meta name="robots" content="noindex" />
      <meta name="referrer" content="no-referrer" />
      <SharedRelease />
    </>
  );
}

function SharedRelease() {
  const { t } = useTranslation('bom');
  const { token = '' } = useParams();
  const query = useQuery(sharedReleaseQuery(usePartNumbers(), token));
  if (hasCode(query.error, 'not_found')) return <StatusPage title={t('sharedNotFound.title')} description={t('sharedNotFound.body')} />;
  const wait = pageState(query);
  if (wait || !query.data) return wait;
  const { orgName, projectKey, projectName, release } = query.data;
  return (
    <Stack gap="6">
      <TitleBar level={1} title={projectName} description={orgName} />
      <ReleaseView release={release} exportName={projectKey.replace('/', '-')} />
    </Stack>
  );
}

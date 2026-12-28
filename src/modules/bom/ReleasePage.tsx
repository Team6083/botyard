import { Button } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuArrowLeft } from 'react-icons/lu';
import { useParams } from 'react-router';
import { pageState } from '../../components/PageStates';
import { RouteButton } from '../../components/RouteLinks';
import { NotFoundPage } from '../../pages/NotFoundPage';
import { useCan, useProject } from '../projects/useProject';
import { bomPath } from './paths';
import { useBomQueries } from './queries';
import { ReleaseView } from './ReleaseView';
import { RenameReleaseDialog } from './RenameReleaseDialog';
import { ShareLinkSection } from './ShareLinkSection';

export function ReleasePage() {
  const { no = '' } = useParams();
  return /^[1-9]\d{0,8}(\.[1-9]\d{0,8})?$/.test(no) ? <ReleaseContent releaseNo={no} /> : <NotFoundPage />;
}

function ReleaseContent({ releaseNo }: { releaseNo: string }) {
  const { t } = useTranslation('bom');
  const project = useProject();
  const canRelease = useCan('bom:release');
  const query = useQuery(useBomQueries().release(releaseNo));
  const [renaming, setRenaming] = useState(false);
  const wait = pageState(query);
  if (wait || !query.data) return wait;
  return (
    <>
      <ReleaseView
        release={query.data}
        exportName={project.prefix}
        start={<RouteButton to={`${bomPath(project)}/releases`} variant="ghost" px="2" aria-label={t('backToReleases')}><LuArrowLeft /></RouteButton>}
        end={canRelease && <Button size="sm" variant="outline" onClick={() => setRenaming(true)}>{t('renameRelease')}</Button>}
      >
        <ShareLinkSection releaseNo={releaseNo} />
      </ReleaseView>
      <RenameReleaseDialog open={renaming} onClose={() => setRenaming(false)} release={query.data} />
    </>
  );
}

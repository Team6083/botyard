import { Alert, Button, HStack, Stack } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';
import { LinkTabs } from '../../components/LinkTabs';
import { pageState } from '../../components/PageStates';
import { useCan, useProject } from '../projects/useProject';
import { bomPath } from './paths';
import { ProblemList } from './ProblemList';
import { useBomQueries } from './queries';
import { ReleaseDialog } from './ReleaseDialog';

/** The draft's pages, under its problems and the release action. */
export function BomLayout() {
  const { t } = useTranslation('bom');
  const base = bomPath(useProject());
  const canRelease = useCan('bom:release');
  const draft = useQuery(useBomQueries().draft);
  const [releasing, setReleasing] = useState(false);
  const wait = pageState(draft);
  if (wait || !draft.data) return wait;
  const { problems } = draft.data;
  const tabs = [
    { to: base, label: t('lines'), end: true },
    { to: `${base}/totals`, label: t('totals') },
    { to: `${base}/overrides`, label: t('overrides') },
    { to: `${base}/custom-parts`, label: t('customParts') },
    { to: `${base}/spare-rules`, label: t('spareRules') },
    { to: `${base}/releases`, label: t('releases') },
  ];
  return (
    <Stack gap="6">
      <HStack justify="space-between" wrap="wrap" gap="3">
        <LinkTabs tabs={tabs} variant="subtle" />
        {/* Hidden while something blocks a release; the list below says what. */}
        {canRelease && problems.length === 0 && <Button size="sm" variant="outline" onClick={() => setReleasing(true)}>{t('release')}</Button>}
      </HStack>
      {problems.length > 0 && (
        <Alert.Root status="warning">
          <Alert.Indicator />
          <Alert.Content gap="2">
            <Alert.Title>{t('problemsTitle')}</Alert.Title>
            <ProblemList problems={problems} />
          </Alert.Content>
        </Alert.Root>
      )}
      <Outlet />
      <ReleaseDialog open={releasing} onClose={() => setReleasing(false)} draft={draft.data} />
    </Stack>
  );
}

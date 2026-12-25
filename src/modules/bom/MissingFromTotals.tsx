import { Alert, HStack } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { usePartNumbers } from '../../api/part-numbers/client';
import { RouteAnchor } from '../../components/RouteLinks';
import { itemsQuery } from '../parts/queries';
import { useProject } from '../projects/useProject';
import { assemblyBomPath } from './paths';
import { useBomQueries } from './queries';
import { unusedItems } from './unused';

/** Why something is not in the totals: what no assembly uses, each with a link to the assembly it can be added to. */
export function MissingFromTotals() {
  const { t } = useTranslation('bom');
  const project = useProject();
  const items = useQuery(itemsQuery(usePartNumbers(), project)).data;
  const lines = useQuery(useBomQueries().lines).data;
  if (!items || !lines) return null;
  const links = unusedItems(items, lines).flatMap((item) => {
    const parent = items.find((i) => i.id === item.parentId);
    return parent ? [{ item, parent }] : [];
  });
  if (links.length === 0) return null;
  return (
    <Alert.Root status="info">
      <Alert.Indicator />
      <Alert.Content gap="2">
        <Alert.Title>{t('notInTotals', { count: links.length })}</Alert.Title>
        <Alert.Description>{t('notInTotalsHelp')}</Alert.Description>
        <HStack wrap="wrap" columnGap="4" rowGap="1" maxH="32" overflowY="auto">
          {links.map(({ item, parent }) => (
            <RouteAnchor key={item.id} to={assemblyBomPath(project, parent)} variant="underline">
              {t('lineOf', { assembly: parent.name, child: item.name })}
            </RouteAnchor>
          ))}
        </HStack>
      </Alert.Content>
    </Alert.Root>
  );
}

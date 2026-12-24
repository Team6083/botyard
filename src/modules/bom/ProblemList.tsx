import { Box, HStack, Stack, Text } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { usePartNumbers, type BomProblem } from '../../api/part-numbers/client';
import { RouteAnchor } from '../../components/RouteLinks';
import { itemPath } from '../parts/paths';
import { itemsQuery } from '../parts/queries';
import { useProject } from '../projects/useProject';
import { useChildName } from './LineChild';
import { assemblyBomPath } from './paths';
import { useBomQueries } from './queries';

/** What blocks a release, each with links to where it is fixed: a part's page, or the assembly holding the line. */
export function ProblemList({ problems }: { problems: BomProblem[] }) {
  const { t } = useTranslation('bom');
  const project = useProject();
  const items = useQuery(itemsQuery(usePartNumbers(), project)).data ?? [];
  const lines = useQuery(useBomQueries().lines).data ?? [];
  const childName = useChildName();

  const links = (p: BomProblem) => {
    // A missing revision is fixed on the part, everything else on the line.
    if (p.code === 'missing_revision') {
      return p.itemIds.flatMap((id) => {
        const item = items.find((i) => i.id === id);
        return item ? [{ key: id, to: itemPath(project, item), text: `${item.partNumber} ${item.name}` }] : [];
      });
    }
    return p.lineIds.flatMap((id) => {
      const line = lines.find((l) => l.id === id);
      const assembly = line && items.find((i) => i.id === line.parentItemId);
      return line && assembly
        ? [{ key: id, to: assemblyBomPath(project, assembly), text: t('lineOf', { assembly: line.parent.name, child: childName(line.childKind, line.child) }) }]
        : [];
    });
  };

  return (
    <Stack gap="2">
      {problems.map((p) => (
        <Box key={p.code}>
          <Text>{t(`problem.${p.code}`, { count: p.code === 'missing_revision' ? p.itemIds.length : p.lineIds.length })}</Text>
          <HStack wrap="wrap" columnGap="4" rowGap="1" maxH="32" overflowY="auto">
            {links(p).map((l) => <RouteAnchor key={l.key} to={l.to} variant="underline">{l.text}</RouteAnchor>)}
          </HStack>
        </Box>
      ))}
    </Stack>
  );
}

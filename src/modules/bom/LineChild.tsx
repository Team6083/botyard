import { Badge, HStack, Text } from '@chakra-ui/react';
import { useCallback, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { BomChildKind, ItemType } from '../../api/part-numbers/client';
import { RouteAnchor } from '../../components/RouteLinks';
import type { PartbookDetails } from './maker';
import { PartDetailsLink } from './PartDetails';

export interface NamedChild {
  name?: string;
  type?: ItemType;
  status?: string;
  /** Everything about a partbook part, opened from its name. */
  part?: PartbookDetails;
}

/** The name of a used thing. A partbook part that was never read has none; its id is never shown. */
export function useChildName() {
  const { t } = useTranslation('bom');
  return useCallback((kind: BomChildKind, child: { name?: string }) => child.name || t(kind === 'partbook' ? 'uncachedPart' : 'unknown'), [t]);
}

/** A used thing: its name, what kind it is, and a warning when it is obsolete, deactivated or gone. */
export function ChildName({ kind, child, to, extra }: { kind: BomChildKind; child: NamedChild; to?: string; extra?: ReactNode }) {
  const { t } = useTranslation('bom');
  const name = useChildName()(kind, child);
  return (
    <HStack wrap="wrap">
      {to ? <RouteAnchor to={to}>{name}</RouteAnchor> : child.part ? <PartDetailsLink part={child.part}>{name}</PartDetailsLink> : <Text>{name}</Text>}
      <Badge variant="outline">{kind !== 'item' ? t(`kindTag.${kind}`) : t(child.type ? `parts:typeTag.${child.type}` : 'kind.item')}</Badge>
      {child.status && child.status !== 'active' && <Badge colorPalette={child.status === 'inactive' ? 'orange' : 'red'}>{t(`status.${child.status}`)}</Badge>}
      {extra}
    </HStack>
  );
}

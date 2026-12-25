import { Badge, HStack, Text } from '@chakra-ui/react';
import { useCallback, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { BomChildKind, ItemType } from '../../api/part-numbers/client';
import { RouteAnchor } from '../../components/RouteLinks';
import { PurchasedName, type Purchased } from './PartDetails';

export interface NamedChild extends Purchased {
  name?: string;
  type?: ItemType;
  status?: string;
}

/** The name of a used thing. A partbook part that was never read has none; its id is never shown. */
export function useChildName() {
  const { t } = useTranslation('bom');
  return useCallback((kind: BomChildKind, child: { name?: string }) => child.name || t(kind === 'partbook' ? 'uncachedPart' : 'unknown'), [t]);
}

/** A used thing: its name, which opens what is known about a purchased one, what kind it is, and a warning when it is obsolete, deactivated or gone. */
export function ChildName({ kind, child, to, extra }: { kind: BomChildKind; child: NamedChild; to?: string; extra?: ReactNode }) {
  const { t } = useTranslation('bom');
  const name = useChildName()(kind, child);
  return (
    <HStack wrap="wrap">
      {to ? <RouteAnchor to={to}>{name}</RouteAnchor> : kind === 'item' ? <Text>{name}</Text> : <PurchasedName name={name} child={child} />}
      <Badge variant="outline">{kind !== 'item' ? t(`kindTag.${kind}`) : t(child.type ? `parts:typeTag.${child.type}` : 'kind.item')}</Badge>
      {child.status && child.status !== 'active' && <Badge colorPalette={child.status === 'inactive' ? 'orange' : 'red'}>{t(`status.${child.status}`)}</Badge>}
      {extra}
    </HStack>
  );
}

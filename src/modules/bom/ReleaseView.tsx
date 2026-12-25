import { Alert, Card, Stack, Text } from '@chakra-ui/react';
import { DataTable, FactList, TitleBar, type DataColumn, type Fact } from '@team6083/ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { BomChildKind, BomRelease, ItemType } from '../../api/part-numbers/client';
import { personName } from '../../api/part-numbers/personName';
import { ChildName, useChildName, type NamedChild } from './LineChild';
import { releaseName } from './paths';
import { SpareRulesTable } from './SpareRulesTable';
import { TotalsTables } from './TotalsTables';

type Snapshot = BomRelease['snapshot'];

interface Props {
  release: BomRelease;
  /** What the names of exported files start with, before the version. */
  exportName: string;
  /** Before and after the heading. */
  start?: ReactNode;
  end?: ReactNode;
  /** Under the facts. */
  children?: ReactNode;
}

/** One release, all of it from its own snapshot: names and numbers are as they were then. */
export function ReleaseView({ release, exportName, start, end, children }: Props) {
  const { t, i18n } = useTranslation('bom');
  const childName = useChildName();
  const { snapshot } = release;

  const childOf = (kind: BomChildKind, id: string): NamedChild => {
    if (kind !== 'item') return snapshot.purchased.find((p) => p.kind === kind && p.id === id) ?? {};
    const item = snapshot.items.find((i) => i.itemId === id);
    return item ? { name: item.name, type: item.type as ItemType } : {};
  };
  const facts: Fact[] = [
    { label: t('releasedAt'), value: new Date(release.releasedAt).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }) },
    // Left out for anonymous visitors.
    ...(release.releasedBy ? [{ label: t('releasedBy'), value: personName(release.releasedBy) }] : []),
    ...(release.note ? [{ label: t('note'), value: <Text whiteSpace="pre-wrap">{release.note}</Text> }] : []),
  ];
  const lineColumns: DataColumn<Snapshot['lines'][number]>[] = [
    { key: 'name', header: t('name'), priority: 'primary', cell: (l) => <ChildName kind={l.childKind} child={childOf(l.childKind, l.childId)} /> },
    { key: 'quantity', header: t('quantity'), numeric: true, width: '6rem', cell: (l) => l.quantity.toLocaleString() },
    { key: 'note', header: t('note'), cell: (l) => l.note && <Text whiteSpace="pre-wrap">{l.note}</Text> },
  ];
  const overrideColumns: DataColumn<Snapshot['overrides'][number]>[] = [
    { key: 'name', header: t('name'), priority: 'primary', cell: (o) => <ChildName kind={o.targetKind} child={childOf(o.targetKind, o.targetId)} /> },
    { key: 'material', header: t('parts:material'), cell: (o) => o.material?.name },
    { key: 'spares', header: t('spares'), numeric: true, width: '8rem', cell: (o) => o.spares?.toLocaleString() },
  ];
  const assembly = (id: string) => snapshot.items.find((i) => i.itemId === id);
  return (
    <Stack gap="8">
      <TitleBar start={start} title={releaseName(release)} end={end} />
      <Card.Root><Card.Body><FactList items={facts} minChildWidth="16rem" /></Card.Body></Card.Root>
      {children}
      {release.warnings.length > 0 && (
        <Alert.Root status="warning">
          <Alert.Indicator />
          <Alert.Content>
            {release.warnings.map((w) => {
              const kind = w.code === 'custom_part_unlinked' ? 'custom' : 'partbook';
              return <Text key={w.code}>{t(`warning.${w.code}`, { names: w.ids.map((id) => childName(kind, childOf(kind, id))).join(t('listSeparator')) })}</Text>;
            })}
          </Alert.Content>
        </Alert.Root>
      )}
      <TotalsTables totals={snapshot.totals} exportName={`${exportName}-BOM-v${release.releaseNo}`} purchasedDetails={snapshot.purchased} overrides={snapshot.overrides} />
      <Section title={t('lines')}>
        <DataTable
          aria-label={t('lines')}
          rows={snapshot.lines}
          columns={lineColumns}
          getRowId={(l) => l.id}
          emptyCell="—"
          groupBy={(l) => l.parentItemId}
          groupLabel={(id) => {
            const a = assembly(id);
            return a ? `${a.partNumber} ${a.name}` : t('unknown');
          }}
        />
      </Section>
      {snapshot.overrides.length > 0 && (
        <Section title={t('overrides')}>
          <DataTable aria-label={t('overrides')} rows={snapshot.overrides} columns={overrideColumns} getRowId={(o) => `${o.targetKind}:${o.targetId}`} emptyCell="—" />
        </Section>
      )}
      {snapshot.spareRules.length > 0 && <Section title={t('spareRules')}><SpareRulesTable rules={snapshot.spareRules} /></Section>}
    </Stack>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack gap="3" as="section">
      <TitleBar title={title} />
      {children}
    </Stack>
  );
}

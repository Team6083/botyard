import { Alert, Card, Stack, Text } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { DataTable, FactList, TitleBar, type DataColumn, type Fact } from '@team6083/ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { LuArrowLeft } from 'react-icons/lu';
import { useParams } from 'react-router';
import type { BomChildKind, BomRelease, ItemType } from '../../api/part-numbers/client';
import { pageState } from '../../components/PageStates';
import { RouteButton } from '../../components/RouteLinks';
import { NotFoundPage } from '../../pages/NotFoundPage';
import { useProject } from '../projects/useProject';
import { ChildName, useChildName, type NamedChild } from './LineChild';
import { bomPath } from './paths';
import { useBomQueries } from './queries';
import { SpareRulesTable } from './SpareRulesTable';
import { TotalsTables } from './TotalsTables';

export function ReleasePage() {
  const { no = '' } = useParams();
  return /^[1-9]\d{0,8}$/.test(no) ? <ReleaseContent releaseNo={Number(no)} /> : <NotFoundPage />;
}

type Snapshot = BomRelease['snapshot'];

/** One release, all of it from its own snapshot: names and numbers are as they were then. */
function ReleaseContent({ releaseNo }: { releaseNo: number }) {
  const { t, i18n } = useTranslation('bom');
  const project = useProject();
  const childName = useChildName();
  const query = useQuery(useBomQueries().release(releaseNo));
  const wait = pageState(query);
  if (wait || !query.data) return wait;
  const release = query.data;
  const { snapshot } = release;

  const childOf = (kind: BomChildKind, id: string): NamedChild => {
    if (kind !== 'item') return snapshot.purchased.find((p) => p.kind === kind && p.id === id) ?? {};
    const item = snapshot.items.find((i) => i.itemId === id);
    return item ? { name: item.name, type: item.type as ItemType } : {};
  };
  const facts: Fact[] = [
    { label: t('releasedAt'), value: new Date(release.releasedAt).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }) },
    // Left out for anonymous visitors.
    ...(release.releasedBy ? [{ label: t('releasedBy'), value: release.releasedBy.name }] : []),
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
      <TitleBar
        start={<RouteButton to={`${bomPath(project)}/releases`} variant="ghost" px="2" aria-label={t('backToReleases')}><LuArrowLeft /></RouteButton>}
        title={release.label ? `v${release.releaseNo} ${release.label}` : `v${release.releaseNo}`}
      />
      <Card.Root><Card.Body><FactList items={facts} minChildWidth="16rem" /></Card.Body></Card.Root>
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
      <TotalsTables totals={snapshot.totals} overrides={snapshot.overrides} />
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

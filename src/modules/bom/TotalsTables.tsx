import { Badge, Box, Button, HStack, Stack, Text } from '@chakra-ui/react';
import { DataTable, EmptyState, TitleBar, type DataColumn, type RowAction } from '@team6083/ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { LuDownload, LuPackage, LuShoppingCart } from 'react-icons/lu';
import type { BomRelease, BomTotals, BomTotalsItem, BomTotalsPurchased } from '../../api/part-numbers/client';
import { CopyText } from '../../components/CopyText';
import { revisionText } from '../parts/itemForm';
import { downloadCsv, itemsCsv, purchasedCsv } from './csv';
import { ChildName } from './LineChild';
import { Makers } from './PartDetails';

interface Props {
  totals: BomTotals;
  /** What the names of the exported files start with. */
  exportName: string;
  /** The purchased parts of a release's snapshot, whose links and notes go into the export. */
  purchasedDetails?: BomRelease['snapshot']['purchased'];
  /** The overrides behind the totals, which only say so for spares: here they mark the materials. */
  overrides?: readonly { targetKind: string; targetId: string; materialId?: string | null; material?: unknown }[];
  /** The page of an item. Left out for a release: its items may look different by now. */
  itemLink?: (item: BomTotalsItem) => string;
  itemActions?: (item: BomTotalsItem) => RowAction[];
  purchasedActions?: (part: BomTotalsPurchased) => RowAction[];
  /** The spares of a row, when they can be changed there; undefined for a row where they cannot. */
  sparesCell?: (row: BomTotalsItem | BomTotalsPurchased) => ReactNode;
  /** Beside the heading of the purchased parts. */
  purchasedEnd?: ReactNode;
  /** Under that heading: what the action beside it does. */
  purchasedHelp?: ReactNode;
}

/** How many of everything the whole machine needs: the team's own parts, then the purchased ones. */
export function TotalsTables({ totals, exportName, purchasedDetails, overrides = [], itemLink, itemActions, purchasedActions, sparesCell, purchasedEnd, purchasedHelp }: Props) {
  const { t } = useTranslation('bom');
  const materialSet = new Set(overrides.filter((o) => o.targetKind === 'item' && (o.materialId || o.material)).map((o) => o.targetId));

  const numbers: DataColumn<BomTotalsItem | BomTotalsPurchased>[] = [
    { key: 'total', header: t('total'), numeric: true, cell: (r) => r.total.toLocaleString() },
    {
      key: 'spares',
      header: t('spares'),
      numeric: true,
      cell: (r) => (
        <HStack justify="end">
          {r.spareSource === 'override' && <Badge>{t('overridden')}</Badge>}
          {sparesCell?.(r) ?? r.spares.toLocaleString()}
        </HStack>
      ),
    },
    { key: 'required', header: t('required'), numeric: true, cell: (r) => <Text fontWeight="semibold">{r.required.toLocaleString()}</Text> },
  ];
  const itemColumns: DataColumn<BomTotalsItem>[] = [
    { key: 'name', header: t('name'), priority: 'primary', cell: (r) => <ChildName kind="item" child={r} to={itemLink?.(r)} /> },
    { key: 'partNumber', header: t('parts:partNumber'), cell: (r) => <CopyText value={r.partNumber} label={t('parts:partNumber')} /> },
    {
      key: 'material',
      header: t('parts:material'),
      cell: (r) =>
        r.material && (
          <HStack wrap="wrap" rowGap="1">
            {r.material.name}
            {materialSet.has(r.itemId) && <Badge>{t('overridden')}</Badge>}
          </HStack>
        ),
    },
    {
      key: 'revision',
      header: t('parts:revision'),
      cell: (r) => {
        // It blocks a release.
        const missing = r.type === 'part' && r.total > 0 && <Badge colorPalette="orange">{t('noRevision')}</Badge>;
        return r.revision ? revisionText(r.revision) : missing;
      },
    },
    ...numbers,
  ];
  const purchasedColumns: DataColumn<BomTotalsPurchased>[] = [
    { key: 'name', header: t('name'), priority: 'primary', cell: (r) => <ChildName kind={r.kind} child={r} /> },
    { key: 'maker', header: t('maker'), cell: (r) => <Makers child={r} /> },
    ...numbers,
  ];
  return (
    <Stack gap="8">
      <Stack gap="3" as="section">
        <TitleBar
          title={t('ownParts')}
          end={totals.items.length > 0 && <ExportButton label={t('exportItems')} onClick={() => downloadCsv(`${exportName}-parts.csv`, itemsCsv(t, totals.items))} />}
        />
        <DataTable
          aria-label={t('ownParts')}
          rows={totals.items}
          columns={itemColumns}
          getRowId={(r) => r.itemId}
          emptyCell="—"
          empty={<EmptyState icon={<LuPackage />} title={t('noItemTotals')} />}
          rowActions={itemActions}
        />
      </Stack>
      <Stack gap="3" as="section">
        <TitleBar
          title={t('purchased')}
          description={purchasedHelp}
          end={
            <HStack>
              {purchasedEnd}
              {totals.purchased.length > 0 && (
                <ExportButton label={t('exportPurchased')} onClick={() => downloadCsv(`${exportName}-cots.csv`, purchasedCsv(t, totals.purchased, purchasedDetails))} />
              )}
            </HStack>
          }
        />
        <DataTable
          aria-label={t('purchased')}
          rows={totals.purchased}
          columns={purchasedColumns}
          getRowId={(r) => `${r.kind}:${r.id}`}
          emptyCell="—"
          empty={<EmptyState icon={<LuShoppingCart />} title={t('noPurchased')} />}
          rowActions={purchasedActions}
        />
      </Stack>
    </Stack>
  );
}

/** Only the icon on a phone. */
function ExportButton({ label, onClick }: { label: string; onClick: () => void }) {
  const { t } = useTranslation('bom');
  return (
    <Button size="sm" variant="outline" aria-label={label} onClick={onClick}>
      <LuDownload />
      <Box as="span" hideBelow="md">{t('exportCsv')}</Box>
    </Button>
  );
}

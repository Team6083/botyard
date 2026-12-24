import { Badge, Stack, Text } from '@chakra-ui/react';
import { DataTable, EmptyState, TitleBar, type DataColumn, type RowAction } from '@team6083/ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { LuPackage, LuShoppingCart } from 'react-icons/lu';
import type { BomTotals, BomTotalsItem, BomTotalsPurchased } from '../../api/part-numbers/client';
import { CopyText } from '../../components/CopyText';
import { revisionText } from '../parts/itemForm';
import { itemPath } from '../parts/paths';
import { useProject } from '../projects/useProject';
import { ChildName, makerText } from './LineChild';

interface Props {
  totals: BomTotals;
  /** Links items to their page; a release's items may look different by now. */
  linkItems?: boolean;
  itemActions?: (item: BomTotalsItem) => RowAction[];
  purchasedActions?: (part: BomTotalsPurchased) => RowAction[];
  /** Beside the heading of the purchased parts. */
  purchasedEnd?: ReactNode;
}

/** How many of everything the whole machine needs: the team's own parts, then the purchased ones. */
export function TotalsTables({ totals, linkItems, itemActions, purchasedActions, purchasedEnd }: Props) {
  const { t } = useTranslation('bom');
  const project = useProject();

  const numbers: DataColumn<BomTotalsItem | BomTotalsPurchased>[] = [
    { key: 'total', header: t('total'), numeric: true, width: '6rem', cell: (r) => r.total.toLocaleString() },
    {
      key: 'spares',
      header: t('spares'),
      numeric: true,
      width: '8rem',
      cell: (r) => (
        <Text>
          {r.spares.toLocaleString()}
          {r.spareSource === 'override' && <Badge ms="2">{t('overridden')}</Badge>}
        </Text>
      ),
    },
    { key: 'required', header: t('required'), numeric: true, width: '6rem', cell: (r) => <Text fontWeight="semibold">{r.required.toLocaleString()}</Text> },
  ];
  const itemColumns: DataColumn<BomTotalsItem>[] = [
    { key: 'name', header: t('name'), priority: 'primary', cell: (r) => <ChildName kind="item" child={r} to={linkItems ? itemPath(project, r) : undefined} /> },
    { key: 'partNumber', header: t('parts:partNumber'), cell: (r) => <CopyText value={r.partNumber} label={t('parts:partNumber')} /> },
    { key: 'material', header: t('parts:material'), cell: (r) => r.material?.name },
    {
      key: 'revision',
      header: t('parts:revision'),
      width: '6rem',
      cell: (r) => {
        if (r.revision) return revisionText(r.revision);
        // It blocks a release.
        return r.type === 'part' && r.total > 0 && <Badge colorPalette="orange">{t('noRevision')}</Badge>;
      },
    },
    ...numbers,
  ];
  const purchasedColumns: DataColumn<BomTotalsPurchased>[] = [
    { key: 'name', header: t('name'), priority: 'primary', cell: (r) => <ChildName kind={r.kind} child={r} /> },
    { key: 'maker', header: t('maker'), cell: (r) => makerText(r) },
    ...numbers,
  ];
  return (
    <Stack gap="8">
      <Stack gap="3" as="section">
        <TitleBar title={t('ownParts')} />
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
        <TitleBar title={t('purchased')} end={purchasedEnd} />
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

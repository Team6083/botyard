import { Badge } from '@chakra-ui/react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { DataTable, EmptyState, type DataColumn } from '@team6083/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuTag } from 'react-icons/lu';
import { useNavigate } from 'react-router';
import type { BomReleaseSummary } from '../../api/part-numbers/client';
import { personName } from '../../api/part-numbers/personName';
import { pageState } from '../../components/PageStates';
import { RouteAnchor } from '../../components/RouteLinks';
import { useProject } from '../projects/useProject';
import { releaseName, releasePath } from './paths';
import { useBomQueries } from './queries';

export function ReleasesPage() {
  const { t, i18n } = useTranslation('bom');
  const project = useProject();
  const navigate = useNavigate();
  // The cursor of each page visited; the last one is the current page's.
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const page = useQuery({ ...useBomQueries().releases(cursors.at(-1)), placeholderData: keepPreviousData });
  const wait = pageState(page);
  if (wait || !page.data) return wait;
  const { items, nextCursor } = page.data;
  const columns: DataColumn<BomReleaseSummary>[] = [
    { key: 'no', header: t('version'), priority: 'primary', cell: (r) => <RouteAnchor to={releasePath(project, r.releaseNo)}>{releaseName(r)}</RouteAnchor> },
    { key: 'at', header: t('releasedAt'), cell: (r) => new Date(r.releasedAt).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }) },
    { key: 'by', header: t('releasedBy'), cell: (r) => r.releasedBy && personName(r.releasedBy) },
    { key: 'warnings', header: t('warnings'), cell: (r) => r.warnings.length > 0 && <Badge colorPalette="orange">{t('warningCount', { count: r.warnings.reduce((n, w) => n + w.ids.length, 0) })}</Badge> },
  ];
  return (
    <DataTable
      aria-label={t('releases')}
      rows={items}
      columns={columns}
      getRowId={(r) => r.id}
      emptyCell="—"
      empty={<EmptyState icon={<LuTag />} title={t('noReleases')} />}
      onRowClick={(r, e) => {
        if (!e.metaKey && !e.ctrlKey) void navigate(releasePath(project, r.releaseNo));
      }}
      pagination={nextCursor || cursors.length > 1 ? {
        page: cursors.length,
        pageSize: 50,
        hasNext: nextCursor != null,
        loading: page.isPlaceholderData,
        onPageChange: (to) => setCursors((c) => (to > c.length ? [...c, nextCursor] : c.slice(0, to))),
      } : undefined}
    />
  );
}

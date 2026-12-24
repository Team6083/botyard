import { DataTable, type DataColumn } from '@team6083/ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import type { Project } from '../../api/part-numbers/client';
import { RouteAnchor } from '../../components/RouteLinks';
import { projectPath } from './paths';
import { VisibilityBadge } from './VisibilityBadge';

export function ProjectTable({ projects, label, empty }: { projects: Project[]; label: string; empty: ReactNode }) {
  const { t } = useTranslation('projects');
  const navigate = useNavigate();
  const columns: DataColumn<Project>[] = [
    { key: 'name', header: t('name'), priority: 'primary', cell: (p) => <RouteAnchor to={projectPath(p)}>{p.name}</RouteAnchor> },
    { key: 'prefix', header: t('prefix'), width: '12rem', cell: (p) => p.prefix },
    { key: 'visibility', header: t('visibility.label'), width: '10rem', cell: (p) => <VisibilityBadge visibility={p.visibility} /> },
  ];
  return (
    <DataTable
      aria-label={label}
      rows={projects}
      columns={columns}
      getRowId={(p) => p.id}
      empty={empty}
      onRowClick={(p, e) => {
        if (!e.metaKey && !e.ctrlKey) void navigate(projectPath(p));
      }}
    />
  );
}

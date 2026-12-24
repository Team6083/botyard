import { Button, HStack, IconButton, Stack, Switch } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { DataTable, EmptyState, FilterBar, toaster, type DataColumn } from '@team6083/ui';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuChevronDown, LuChevronRight, LuFolder, LuPackage, LuPlus } from 'react-icons/lu';
import { useNavigate } from 'react-router';
import { usePartNumbers, type Item } from '../../api/part-numbers/client';
import { CopyText } from '../../components/CopyText';
import { PageError, PageSkeleton } from '../../components/PageStates';
import { RouteAnchor } from '../../components/RouteLinks';
import { useCan, useProject } from '../projects/useProject';
import { CreateItemDialog } from './CreateItemDialog';
import { ItemBadges } from './ItemBadges';
import { hasMaterial } from './itemForm';
import { MaterialBar } from './MaterialBar';
import { itemPath } from './paths';
import { itemsQuery } from './queries';
import { RevisionCell } from './RevisionCell';
import { matchesText, treeRows, type TreeRow } from './tree';

/** The project's whole item tree. */
export function PartsPage() {
  const { t } = useTranslation('parts');
  const project = useProject();
  const canEdit = useCan('numbering:edit');
  const navigate = useNavigate();
  const query = useQuery(itemsQuery(usePartNumbers(), project));
  const [text, setText] = useState('');
  const [showObsolete, setShowObsolete] = useState(false);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<readonly string[]>([]);
  const items = query.data;
  const rows = useMemo(
    () =>
      treeRows(
        (items ?? []).filter((i) => showObsolete || i.status === 'active'),
        (i) => matchesText(i, text),
        // A search shows every match.
        text.trim() ? new Set() : collapsed,
      ),
    [items, showObsolete, text, collapsed],
  );
  if (!items) return query.isPending ? <PageSkeleton /> : <PageError error={query.error} onRetry={() => void query.refetch()} />;

  const canPick = (item: Item) => hasMaterial(item.type) && item.status === 'active';
  // Picks stay through a search, so that parts found one after another can be changed together.
  const picked = items.filter((i) => selected.includes(i.id) && canPick(i));

  const copyFolder = async (path: string) => {
    try {
      await navigator.clipboard.writeText(path);
      toaster.success({ title: t('common:copied', { what: t('folder') }), description: path });
    } catch {
      toaster.error({ title: t('common:copyFailed') });
    }
  };
  const toggle = (id: string) =>
    setCollapsed((old) => {
      const next = new Set(old);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const columns: DataColumn<TreeRow>[] = [
    {
      key: 'name',
      header: t('name'),
      priority: 'primary',
      cell: ({ item, depth, hasChildren }) => (
        <HStack gap="1" ps={`${depth * 1.25}rem`}>
          {hasChildren && !text.trim() ? (
            <IconButton
              size="2xs"
              variant="ghost"
              _expanded={{ bg: 'transparent' }}
              _hover={{ bg: 'bg.muted' }}
              aria-expanded={!collapsed.has(item.id)}
              aria-label={t(collapsed.has(item.id) ? 'expand' : 'collapse', { name: item.name })}
              onClick={() => toggle(item.id)}
            >
              {collapsed.has(item.id) ? <LuChevronRight /> : <LuChevronDown />}
            </IconButton>
          ) : (
            <HStack w="6" flexShrink="0" />
          )}
          <RouteAnchor to={itemPath(project, item)} color={item.status === 'obsolete' ? 'fg.muted' : undefined}>{item.name}</RouteAnchor>
          <ItemBadges item={item} />
        </HStack>
      ),
    },
    { key: 'partNumber', header: t('partNumber'), cell: ({ item }) => <CopyText value={item.partNumber} label={t('partNumber')} /> },
    { key: 'material', header: t('material'), priority: 'secondary', cell: ({ item }) => item.material?.name },
    { key: 'revision', header: t('revision'), priority: 'secondary', cell: ({ item }) => item.type === 'part' && <RevisionCell item={item} /> },
  ];

  return (
    <Stack gap="4">
      <FilterBar
        search={{ value: text, onChange: setText, placeholder: t('search') }}
        activeCount={showObsolete ? 1 : 0}
        onClear={() => setShowObsolete(false)}
        actions={canEdit && (
          <Button size="sm" onClick={() => setCreating(true)}>
            <LuPlus />
            {t('create')}
          </Button>
        )}
      >
        <Switch.Root checked={showObsolete} onCheckedChange={(e) => setShowObsolete(e.checked)}>
          <Switch.HiddenInput />
          <Switch.Control />
          <Switch.Label>{t('showObsolete')}</Switch.Label>
        </Switch.Root>
      </FilterBar>
      <DataTable
        aria-label={t('tab')}
        rows={rows}
        columns={columns}
        getRowId={(r) => r.item.id}
        selection={canEdit ? { selected: picked.map((i) => i.id), onChange: setSelected, canSelect: ({ item }) => canPick(item) } : undefined}
        emptyCell="—"
        empty={<EmptyState icon={<LuPackage />} title={t('common:noMatches')} />}
        // The tree shows where an item is; its path is only for finding the files, so it is not a column.
        rowActions={({ item }) => (item.folderPath ? [{ value: 'folder', label: t('copyFolder'), icon: <LuFolder />, onSelect: () => void copyFolder(item.folderPath) }] : [])}
        onRowClick={({ item }, e) => {
          if (!e.metaKey && !e.ctrlKey) void navigate(itemPath(project, item));
        }}
      />
      <MaterialBar picked={picked} onClear={() => setSelected([])} onDone={(ids) => setSelected((old) => old.filter((id) => !ids.includes(id)))} />
      <CreateItemDialog open={creating} onClose={() => setCreating(false)} items={items} />
    </Stack>
  );
}

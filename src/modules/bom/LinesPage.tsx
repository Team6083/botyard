import { Badge, Box, Button, Grid, Icon, Stack, Text } from '@chakra-ui/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, DataTable, EmptyState, TitleBar, type DataColumn } from '@team6083/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LuListTree, LuPlus, LuTrash2, LuTriangleAlert } from 'react-icons/lu';
import { Link, useSearchParams } from 'react-router';
import { body, ifMatch, usePartNumbers, type BomLine, type Item } from '../../api/part-numbers/client';
import { CopyText } from '../../components/CopyText';
import { pageState } from '../../components/PageStates';
import { EditableCell } from '../../components/ui/editable-cell';
import { wholeNumber } from '../../components/ui/form';
import { useDialogTarget } from '../../components/useDialogTarget';
import { itemPath } from '../parts/paths';
import { itemsQuery } from '../parts/queries';
import { treeRows } from '../parts/tree';
import { useCan, useProject } from '../projects/useProject';
import { AddLineDialog } from './AddLineDialog';
import { ConfirmDelete } from '../../components/ConfirmDelete';
import { ChildName, makerText, useChildName } from './LineChild';
import { assemblyBomPath } from './paths';
import { useBomMutation, useBomQueries } from './queries';
import { unusedItems } from './unused';

const quantityText = wholeNumber(1, 9999);

/** A line, or an item of the assembly that has none yet: that one shows quantity 0, and typing a quantity adds its line. */
type Row = Pick<BomLine, 'childKind' | 'childId' | 'child' | 'quantity' | 'note'> & { line?: BomLine };

const unusedRow = (item: Item): Row => ({
  childKind: 'item',
  childId: item.id,
  child: { partNumber: item.partNumber, name: item.name, type: item.type, status: item.status },
  quantity: 0,
  note: '',
});

/** What each assembly uses: the assemblies on the left, the lines of the chosen one on the right. */
export function LinesPage() {
  const project = useProject();
  const items = useQuery(itemsQuery(usePartNumbers(), project));
  const lines = useQuery(useBomQueries().lines);
  const [params] = useSearchParams();
  const wait = pageState(items, lines);
  if (wait || !items.data || !lines.data) return wait;
  const assemblies = items.data.filter((i) => i.type === 'assembly');
  const selected = assemblies.find((a) => a.code === params.get('assembly')) ?? assemblies.find((a) => a.parentId === null);
  if (!selected) return null;
  return (
    <Grid templateColumns={{ base: 'minmax(0, 1fr)', lg: '18rem minmax(0, 1fr)' }} gap="6" alignItems="start">
      <AssemblyList assemblies={assemblies} lines={lines.data} selected={selected} />
      <AssemblyLines key={selected.id} assembly={selected} items={items.data} lines={lines.data} />
    </Grid>
  );
}

function AssemblyList({ assemblies, lines, selected }: { assemblies: Item[]; lines: BomLine[]; selected: Item }) {
  const { t } = useTranslation('bom');
  const project = useProject();
  // An obsolete assembly shows only while it still has lines to clean up.
  const rows = treeRows(assemblies, (a) => a.status === 'active' || lines.some((l) => l.parentItemId === a.id), new Set());
  return (
    <Box as="nav" aria-label={t('assemblies')} maxH={{ base: '60', lg: '70vh' }} overflowY="auto" borderWidth="1px" rounded="md" p="1">
      {rows.map(({ item, depth }) => {
        const own = lines.filter((l) => l.parentItemId === item.id);
        const current = item.id === selected.id;
        return (
          <Button
            key={item.id}
            asChild
            size="sm"
            w="full"
            justifyContent="start"
            variant={current ? 'subtle' : 'ghost'}
            ps={`${0.75 + depth}rem`}
            fontWeight={current ? 'semibold' : 'normal'}
          >
            <Link to={assemblyBomPath(project, item)} aria-current={current ? 'page' : undefined}>
              <Text truncate>{item.name}</Text>
              {own.some((l) => l.problems.length > 0) && <Icon color="orange.fg" aria-label={t('hasProblems')}><LuTriangleAlert /></Icon>}
              {own.length > 0 && <Badge ms="auto">{own.length}</Badge>}
            </Link>
          </Button>
        );
      })}
    </Box>
  );
}

function AssemblyLines({ assembly, items, lines }: { assembly: Item; items: Item[]; lines: BomLine[] }) {
  const { t } = useTranslation('bom');
  const project = useProject();
  const canEdit = useCan('bom:edit');
  const childName = useChildName();
  const queries = useBomQueries();
  const query = useQuery(queries.lines);
  const [adding, setAdding] = useState(false);
  const deleting = useDialogTarget<BomLine>();
  const remove = useBomMutation((api, path, line: BomLine) =>
    body(api.DELETE('/projects/{org}/{proj}/bom/lines/{lineId}', { params: { path: { ...path, lineId: line.id }, header: ifMatch(line.version) } })),
  );
  const client = useQueryClient();
  const save = useBomMutation(async (api, path, { id, patch }: { id: string; patch: { quantity?: number; note?: string } }) => {
    const line = client.getQueryData(queries.lines.queryKey)?.find((l) => l.id === id);
    if (!line) throw new ApiError(404, 'not_found', '', {});
    return body(api.PATCH('/projects/{org}/{proj}/bom/lines/{lineId}', { params: { path: { ...path, lineId: id }, header: ifMatch(line.version) }, body: patch }));
  }, { inline: true });
  const add = useBomMutation((api, path, { childId, quantity }: { childId: string; quantity: number }) =>
    body(api.POST('/projects/{org}/{proj}/bom/lines', { params: { path }, body: { parentItemId: assembly.id, childKind: 'item', childId, quantity, note: '' } })),
  { inline: true });
  const own = lines.filter((l) => l.parentItemId === assembly.id);
  const load = async (id: string) => (await query.refetch({ throwOnError: true })).data?.find((l) => l.id === id);
  const active = assembly.status === 'active';
  const rows: Row[] = [
    ...own.map((line) => ({ ...line, line })),
    ...(active ? unusedItems(items, lines).filter((i) => i.parentId === assembly.id).map(unusedRow) : []),
  ];

  const columns: DataColumn<Row>[] = [
    {
      key: 'name',
      header: t('name'),
      priority: 'primary',
      cell: (l) => {
        const item = l.childKind === 'item' ? items.find((i) => i.id === l.childId) : undefined;
        return (
          <ChildName
            kind={l.childKind}
            child={l.child}
            to={item && itemPath(project, item)}
            extra={
              l.line
                ? l.line.problems.includes('outside_subtree') && <Badge colorPalette="red">{t('outsideSubtree')}</Badge>
                : <Badge colorPalette="orange">{t('noQuantity')}</Badge>
            }
          />
        );
      },
    },
    {
      key: 'number',
      header: t('numberOrModel'),
      cell: (l) => (l.child.partNumber ? <CopyText value={l.child.partNumber} label={t('parts:partNumber')} /> : makerText(l.child)),
    },
    {
      key: 'quantity',
      header: t('quantity'),
      numeric: true,
      cell: (l) => {
        if (!canEdit) return l.quantity.toLocaleString();
        return (
          <EditableCell
            numeric
            value={String(l.quantity)}
            display={l.quantity.toLocaleString()}
            label={t('quantityOf', { name: childName(l.childKind, l.child) })}
            validate={(v) => (quantityText.safeParse(v).success ? undefined : t('quantityInvalid'))}
            onSave={(v) => (l.line ? save.mutateAsync({ id: l.line.id, patch: { quantity: Number(v) } }) : add.mutateAsync({ childId: l.childId, quantity: Number(v) }))}
          />
        );
      },
    },
    {
      key: 'note',
      header: t('note'),
      cell: (l) => {
        const { line } = l;
        if (!canEdit || !line) return l.note && <Text whiteSpace="pre-wrap">{l.note}</Text>;
        return (
          <EditableCell
            multiline
            value={l.note}
            maxLength={500}
            label={t('noteOf', { name: childName(l.childKind, l.child) })}
            onSave={(note) => save.mutateAsync({ id: line.id, patch: { note } })}
          />
        );
      },
    },
  ];

  return (
    <Stack gap="3">
      <TitleBar
        title={assembly.name}
        after={!active && <Badge colorPalette="red">{t('status.obsolete')}</Badge>}
        // Below the title, not beside it: the smaller monospaced text never lines up there, and long names push it down.
        description={<Box as="span" display="block" mt="-2"><CopyText value={assembly.partNumber} label={t('parts:partNumber')} /></Box>}
        end={canEdit && active && (
          <Button size="sm" onClick={() => setAdding(true)}>
            <LuPlus />
            {t('addLine')}
          </Button>
        )}
      />
      <DataTable
        aria-label={t('linesOf', { name: assembly.name })}
        rows={rows}
        columns={columns}
        // Not the line's id: a row stays the same one when typing a quantity adds its line.
        getRowId={(l) => `${l.childKind} ${l.childId}`}
        emptyCell="—"
        empty={<EmptyState icon={<LuListTree />} title={t('noLines')} description={canEdit && active ? t('noLinesHelp') : undefined} />}
        rowActions={canEdit ? ({ line }) => (line ? [
          { value: 'delete', label: t('common:actions.delete'), icon: <LuTrash2 />, danger: true, onSelect: () => deleting.show(line) },
        ] : []) : undefined}
      />
      <AddLineDialog open={adding} onClose={() => setAdding(false)} assembly={assembly} items={items} lines={own} />
      {deleting.target && (
        <ConfirmDelete
          open={deleting.open}
          onClose={deleting.close}
          title={t('deleteLineTitle')}
          body={t('deleteLineBody', { assembly: assembly.name, child: childName(deleting.target.childKind, deleting.target.child) })}
          target={deleting.target}
          load={() => load(deleting.target!.id)}
          remove={remove}
        />
      )}
    </Stack>
  );
}

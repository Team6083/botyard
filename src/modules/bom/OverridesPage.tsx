import { Stack, Text } from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { DataTable, EmptyState, type DataColumn } from '@team6083/ui';
import { useTranslation } from 'react-i18next';
import { LuPencil, LuSlidersHorizontal, LuTrash2 } from 'react-icons/lu';
import { body, ifMatch, usePartNumbers, type BomOverride } from '../../api/part-numbers/client';
import { useSession } from '../../auth/useSession';
import { pageState } from '../../components/PageStates';
import { useDialogTarget } from '../../components/useDialogTarget';
import { itemPath } from '../parts/paths';
import { itemsQuery } from '../parts/queries';
import { useCan, useProject } from '../projects/useProject';
import { ConfirmDelete } from '../../components/ConfirmDelete';
import { useMaterials } from '../parts/queries';
import { ChildName, useChildName, type NamedChild } from './LineChild';
import { OverrideDialog, type OverrideTarget } from './OverrideDialog';
import { SparesCell } from './SparesCell';
import { useBomMutation, useBomQueries } from './queries';

export function OverridesPage() {
  const { t } = useTranslation('bom');
  const project = useProject();
  const canEdit = useCan('bom:edit');
  const { user } = useSession();
  const childName = useChildName();
  const queries = useBomQueries();
  const overrides = useQuery(queries.overrides);
  const items = useQuery(itemsQuery(usePartNumbers(), project));
  const customParts = useQuery(queries.customParts);
  const totals = useQuery(queries.totals);
  const materials = useMaterials();
  const editing = useDialogTarget<OverrideTarget>();
  const deleting = useDialogTarget<BomOverride>();
  const remove = useBomMutation((api, path, o: BomOverride) =>
    body(api.DELETE('/projects/{org}/{proj}/bom/overrides/{targetKind}/{targetId}', {
      params: { path: { ...path, targetKind: o.targetKind, targetId: o.targetId }, header: ifMatch(o.version) },
    })),
  );
  const wait = pageState(overrides, items, customParts, totals);
  if (wait || !overrides.data || !items.data || !customParts.data || !totals.data) return wait;

  const itemOf = (o: BomOverride) => (o.targetKind === 'item' ? items.data.find((i) => i.id === o.targetId) : undefined);
  const childOf = (o: BomOverride): NamedChild => {
    if (o.targetKind === 'item') return itemOf(o) ?? {};
    if (o.targetKind === 'custom') return { name: customParts.data.find((p) => p.id === o.targetId)?.name };
    return totals.data.purchased.find((p) => p.kind === 'partbook' && p.id === o.targetId) ?? {};
  };
  const materialName = (o: BomOverride) => {
    if (!o.materialId) return null;
    // The totals carry the name too, which is all an anonymous visitor can read.
    const material = totals.data.items.find((i) => i.itemId === o.targetId)?.material;
    const name = material?.id === o.materialId ? material.name : materials.data?.find((m) => m.id === o.materialId)?.name;
    return name ?? <Text color="fg.muted">{t(user ? 'nameUnavailable' : 'common:signInForName')}</Text>;
  };
  const nameOf = (o: BomOverride) => childName(o.targetKind, childOf(o));

  const columns: DataColumn<BomOverride>[] = [
    {
      key: 'name',
      header: t('name'),
      priority: 'primary',
      cell: (o) => {
        const item = itemOf(o);
        return <ChildName kind={o.targetKind} child={childOf(o)} to={item && itemPath(project, item)} />;
      },
    },
    { key: 'material', header: t('parts:material'), cell: materialName },
    { key: 'spares', header: t('spares'), numeric: true, cell: (o) => (canEdit && itemOf(o)?.type !== 'assembly' ? <SparesCell target={{ kind: o.targetKind, id: o.targetId, name: nameOf(o) }} spares={o.spares ?? undefined} /> : o.spares?.toLocaleString()) },
  ];
  return (
    <Stack gap="4">
      <Text color="fg.muted">{t(canEdit ? 'overridesHelpEdit' : 'overridesHelp')}</Text>
      <DataTable
        aria-label={t('overrides')}
        rows={overrides.data}
        columns={columns}
        getRowId={(o) => `${o.targetKind}:${o.targetId}`}
        emptyCell="—"
        empty={<EmptyState icon={<LuSlidersHorizontal />} title={t('noOverrides')} />}
        rowActions={canEdit ? (o) => [
          // An override on an assembly predates the rule against them and can only be deleted.
          ...(itemOf(o)?.type === 'assembly' ? [] : [{ value: 'edit', label: t('common:actions.edit'), icon: <LuPencil />, onSelect: () => editing.show({ kind: o.targetKind, id: o.targetId, name: nameOf(o) }) }]),
          { value: 'delete', label: t('common:actions.delete'), icon: <LuTrash2 />, danger: true, onSelect: () => deleting.show(o) },
        ] : undefined}
      />
      {editing.target && <OverrideDialog open={editing.open} onClose={editing.close} target={editing.target} />}
      {deleting.target && (
        <ConfirmDelete
          open={deleting.open}
          onClose={deleting.close}
          title={t('deleteOverrideTitle')}
          body={t('deleteOverrideBody', { name: nameOf(deleting.target) })}
          target={deleting.target}
          load={async () => (await overrides.refetch({ throwOnError: true })).data?.find((o) => o.targetKind === deleting.target!.targetKind && o.targetId === deleting.target!.targetId)}
          remove={remove}
        />
      )}
    </Stack>
  );
}
